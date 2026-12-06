import * as THREE from 'three';
import {
  CBF_HAZARD_CENTER,
  CBF_HAZARD_RADIUS_M,
  CBF_SAFETY_MARGIN_M,
  GCS_LAUNCH_LOCAL_OFFSET,
  GCS_PAD_WORLD_XZ,
  SAR_TARGET_WORLD_XZ,
  type HeroNavLedMode,
  type PadBeaconMode,
  type SwarmActivityFrame,
  type SwarmActivityPhaseId,
} from '../engines/swarmActivityDirector';
import { createVolumetricFieldMaterial, updateVolumetricFieldUniforms } from './glslShaderLibrary';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import type { TacticalPropMaterials } from './stratosGeometry';
import { createWindShearLidarMaterial, sampleAlpineCanyonHeight } from './stratosShaders';

export interface LivingSwarmActorsRig {
  readonly rootGroup: THREE.Group;
  readonly gcsPadGroup: THREE.Group;
  readonly commanderGroup: THREE.Group;
  readonly gcsDeckWorldY: number;
  readonly sarTargetGroundY: number;
  readonly gcsWorldAnchor: readonly [number, number, number];
  readonly update: (frame: Readonly<SwarmActivityFrame>, dt: number, motionScale: number) => void;
}

interface CommanderAnimatedParts {
  readonly torsoGroup: THREE.Group;
  readonly headGroup: THREE.Group;
  readonly leftEyeGroup: THREE.Group;
  readonly rightEyeGroup: THREE.Group;
  readonly leftShoulderPivot: THREE.Group;
  readonly rightShoulderPivot: THREE.Group;
  readonly controllerLedMat: THREE.MeshStandardMaterial;
  readonly arLensMat: THREE.MeshStandardMaterial;
}

interface HeroSarDroneRig {
  readonly group: THREE.Group;
  readonly rotors: readonly THREE.Group[];
  readonly navLedMat: THREE.MeshStandardMaterial;
  readonly lidarConeMesh: THREE.Mesh;
  readonly lidarConeMat: THREE.ShaderMaterial;
}

interface RadarConsoleRig {
  readonly group: THREE.Group;
  readonly canvas: HTMLCanvasElement | null;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly texture: THREE.CanvasTexture | null;
  readonly draw: (frame: Readonly<SwarmActivityFrame>) => void;
}

const COLOR_EMERALD_HEX = 0x34d399;
const COLOR_CYAN_HEX = 0x38bdf8;
const COLOR_AMBER_HEX = 0xfbbf24;
const COLOR_CRIMSON_HEX = 0xf43f5e;
const COLOR_RTB_HEX = 0x10b981;

/**
 * Computes the grounded elevation for the SE Alpine ridge Mobile GCS Launch Pad Overlook
 * so that every corner of the structural concrete deck sits solidly anchored into terrain.
 */
export function computeGcsPadDeckY(): number {
  const [cx, cz] = GCS_PAD_WORLD_XZ;
  let maxGround = sampleAlpineCanyonHeight(cx, cz);
  const sampleOffsets: ReadonlyArray<readonly [number, number]> = [
    [-5.5, -5.0],
    [5.5, -5.0],
    [-5.5, 5.0],
    [5.5, 5.0],
    [0, -5.5],
    [5.5, 0],
  ];
  for (let i = 0; i < sampleOffsets.length; i++) {
    const h = sampleAlpineCanyonHeight(cx + sampleOffsets[i][0], cz + sampleOffsets[i][1]);
    if (h > maxGround) maxGround = h;
  }
  return maxGround + 0.55;
}

function createRadarConsoleRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): RadarConsoleRig {
  const group = new THREE.Group();
  group.name = 'gcs-boids-cbf-radar-console';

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

  // Twin armored pedestal legs + base plate
  const basePlateGeo = reg.track(new THREE.BoxGeometry(2.35, 0.14, 1.35));
  const basePlate = new THREE.Mesh(basePlateGeo, mats.obsidianMetal);
  basePlate.position.set(0, 0.07, 0);
  group.add(basePlate);

  const legGeo = reg.track(new THREE.BoxGeometry(0.24, 1.48, 0.34));
  for (const lx of [-0.78, 0.78]) {
    const leg = new THREE.Mesh(legGeo, mats.brushedTitanium);
    leg.position.set(lx, 0.82, -0.08);
    leg.castShadow = true;
    group.add(leg);
  }

  // Rugged tactical keyboard & telemetry shelf
  const deskGeo = reg.track(new THREE.BoxGeometry(2.48, 0.18, 1.18));
  const desk = new THREE.Mesh(deskGeo, mats.obsidianMetal);
  desk.position.set(0, 1.56, 0.08);
  desk.castShadow = true;
  group.add(desk);

  const keysGeo = reg.track(new THREE.BoxGeometry(1.45, 0.05, 0.48));
  const keysMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x16241d,
      emissive: new THREE.Color(0x134e3a),
      emissiveIntensity: 0.65,
      roughness: 0.42,
    }),
  );
  const keys = new THREE.Mesh(keysGeo, keysMat);
  keys.position.set(-0.22, 1.67, 0.24);
  group.add(keys);

  // Tilted rugged monitor housing + protective sun-hood
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 2.38, -0.18);
  monitorGroup.rotation.x = -0.22;

  const bezelGeo = reg.track(new THREE.BoxGeometry(2.58, 1.88, 0.22));
  const bezel = new THREE.Mesh(bezelGeo, mats.obsidianMetal);
  bezel.castShadow = true;
  monitorGroup.add(bezel);

  const hoodTopGeo = reg.track(new THREE.BoxGeometry(2.64, 0.08, 0.42));
  const hoodTop = new THREE.Mesh(hoodTopGeo, mats.brushedTitanium);
  hoodTop.position.set(0, 0.96, 0.12);
  monitorGroup.add(hoodTop);

  // Side luminous status strips (emissive only, zero extra dynamic lights)
  const stripGeo = reg.track(new THREE.BoxGeometry(0.07, 1.56, 0.08));
  for (const sx of [-1.26, 1.26]) {
    const strip = new THREE.Mesh(stripGeo, mats.cyanEmissive);
    strip.position.set(sx, 0, 0.12);
    monitorGroup.add(strip);
  }

  // Procedural CanvasTexture screen panel (self-lit MeshBasicMaterial for crisp visibility)
  const screenGeo = reg.track(new THREE.PlaneGeometry(2.36, 1.68));
  const screenMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: texture ?? undefined,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0, 0.125);
  monitorGroup.add(screenMesh);

  group.add(monitorGroup);

  const phaseTitleMap: Record<SwarmActivityPhaseId, string> = {
    swarm_launch: '01 SWARM LAUNCH',
    lidar_sar_sweep: '02 LIDAR SAR SWEEP',
    cbf_evade: '03 CBF OBSTACLE EVADE',
    target_rtb: '04 TARGET LOCK & RTB',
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

    // Deep olive-charcoal C2 radar background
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
    ctx.fillText('STRATOS // BOIDS-CBF RADAR', 22, 32);

    ctx.fillStyle = accent;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(phaseTitleMap[frame.phase], w - 20, 32);
    ctx.textAlign = 'left';

    // Circular radar scope on left side
    const cx = 166;
    const cy = 216;
    const maxR = 132;

    ctx.fillStyle = 'rgba(10, 28, 22, 0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fill();

    // Concentric range rings
    for (let rIdx = 1; rIdx <= 3; rIdx++) {
      ctx.strokeStyle = rIdx === 3 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(52, 211, 153, 0.34)';
      ctx.lineWidth = rIdx === 3 ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR * rIdx) / 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs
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
      frame.phase === 'cbf_evade' ? 'rgba(244, 63, 94, 0.22)' : 'rgba(52, 211, 153, 0.22)';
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

    // Plot the 3 Hero SAR Drones + Boids velocity vectors
    for (let i = 0; i < 3; i++) {
      const d = frame.heroDrones[i];
      const rx = cx + Math.max(-108, Math.min(108, (d.position[0] - 42) * 2.1));
      const ry = cy + Math.max(-108, Math.min(108, (d.position[2] - 42) * 2.1));

      // Heading vector arrow
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - Math.sin(d.yawRad) * 18, ry - Math.cos(d.yawRad) * 18);
      ctx.stroke();

      // Drone blip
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

    // Right Telemetry Readout Column
    const colX = 320;
    const colW = 180;
    ctx.fillStyle = 'rgba(13, 27, 21, 0.92)';
    ctx.fillRect(colX, 58, colW, 312);
    ctx.strokeStyle = 'rgba(154, 178, 162, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(colX, 58, colW, 312);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('BOIDS + CBF SAFE', colX + 12, 82);

    ctx.fillStyle = '#edf3ee';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`CLEAR: ${frame.cbfMinClearanceM.toFixed(1)} m`, colX + 12, 110);
    ctx.fillText(`BARRIER: h(x) >= 0`, colX + 12, 134);

    ctx.fillStyle = frame.cbfHazard.active ? '#f43f5e' : '#34d399';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(frame.cbfHazard.active ? 'RF HAZARD: EVADE' : 'AIRSPACE: LOCKED', colX + 12, 162);

    // 3 Hero SAR Drone altitude bars
    for (let i = 0; i < 3; i++) {
      const d = frame.heroDrones[i];
      const by = 194 + i * 48;
      ctx.fillStyle = '#b4c5ba';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`${d.id}  ALT ${d.position[1].toFixed(0)}m`, colX + 12, by);

      ctx.fillStyle = '#182820';
      ctx.fillRect(colX + 12, by + 8, colW - 24, 12);
      const fillRatio = Math.max(0.15, Math.min(1, d.position[1] / 46));
      ctx.fillStyle = accent;
      ctx.fillRect(colX + 12, by + 8, (colW - 24) * fillRatio, 12);
    }

    // Bottom status badge
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('UWB-VIO + BFT OK', colX + 12, 356);

    texture.needsUpdate = true;
  };

  return { group, canvas, ctx, texture, draw };
}

/**
 * Builds the Sculpted 3D Tactical Airspace Swarm Commander:
 * - Strictly back-tilted sculpted hair NEVER covering front +Z face
 * - Bright warm skin tone with subtle console-bounce emissive (emissive-only lighting)
 * - 3D eyes (white sclera + dark iris + pupil + bright white catchlight) + natural blink
 * - Arched eyebrows, sculpted nose, warm confident smile, translucent AR HUD glasses
 * - Comms headset with mic boom + glowing cyan status LED
 * - Slate-olive SAR field jacket with luminous amber/cyan chest mission patch
 * - Articulated arms raising rugged UAV controller & pointing skyward toward V-formation swarm
 */
function buildSwarmCommanderRig(
  reg: DisposableRegistry,
  mats: TacticalPropMaterials,
): { group: THREE.Group; parts: CommanderAnimatedParts } {
  const group = new THREE.Group();
  group.name = 'tactical-swarm-commander';

  // Dedicated high-craft commander materials (emissive-assisted PBR)
  const skinMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0xf1c5a8,
      emissive: new THREE.Color(0x453124),
      emissiveIntensity: 0.32,
      roughness: 0.54,
      metalness: 0.03,
    }),
  );
  const hairMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const scleraMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x6e7680),
      emissiveIntensity: 0.42,
      roughness: 0.16,
    }),
  );
  const irisMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2838,
      roughness: 0.14,
      metalness: 0.1,
    }),
  );
  const pupilMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0x05070a,
    }),
  );
  const catchlightMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );
  const lipMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0xc26e5c,
      emissive: new THREE.Color(0x3a1c16),
      emissiveIntensity: 0.25,
      roughness: 0.48,
    }),
  );
  const jacketMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x455f4d,
      emissive: new THREE.Color(0x132018),
      emissiveIntensity: 0.24,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const jacketTrimMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x222c28,
      roughness: 0.65,
      metalness: 0.16,
    }),
  );
  const pantsMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x2b3532,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  const bootMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x181d1c,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const gloveMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x202725,
      roughness: 0.74,
      metalness: 0.1,
    }),
  );
  const arLensMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
      metalness: 0.35,
      depthWrite: false,
    }),
  );
  const controllerLedMat = reg.track(
    new THREE.MeshStandardMaterial({
      color: COLOR_EMERALD_HEX,
      emissive: new THREE.Color(COLOR_EMERALD_HEX),
      emissiveIntensity: 1.5,
      roughness: 0.22,
    }),
  );

  // Grounding contact shadow disc
  const shadowDiscGeo = reg.track(new THREE.CircleGeometry(0.95, 20));
  const shadowDisc = new THREE.Mesh(shadowDiscGeo, mats.shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  // Legs & tactical SAR alpine boots (confident braced stance)
  const bootGeo = reg.track(new THREE.BoxGeometry(0.32, 0.24, 0.52));
  const calfGeo = reg.track(new THREE.CylinderGeometry(0.145, 0.135, 0.82, 12));
  const kneePadGeo = reg.track(new THREE.BoxGeometry(0.22, 0.22, 0.12));
  const thighGeo = reg.track(new THREE.CylinderGeometry(0.175, 0.15, 0.86, 12));

  for (const side of [-1, 1]) {
    const legX = side * 0.26;
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(legX, 0.12, 0.08);
    boot.castShadow = true;
    group.add(boot);

    const calf = new THREE.Mesh(calfGeo, pantsMat);
    calf.position.set(legX, 0.62, 0.0);
    calf.castShadow = true;
    group.add(calf);

    const kneePad = new THREE.Mesh(kneePadGeo, jacketTrimMat);
    kneePad.position.set(legX, 1.02, 0.14);
    group.add(kneePad);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(legX, 1.44, 0.0);
    thigh.castShadow = true;
    group.add(thigh);
  }

  // Pelvis & Tactical Utility Belt with Buckle & UWB Pouch
  const pelvisGeo = reg.track(new THREE.BoxGeometry(0.84, 0.34, 0.46));
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.set(0, 1.86, 0);
  group.add(pelvis);

  const beltGeo = reg.track(new THREE.BoxGeometry(0.9, 0.14, 0.5));
  const belt = new THREE.Mesh(beltGeo, jacketTrimMat);
  belt.position.set(0, 1.96, 0);
  group.add(belt);

  const buckleGeo = reg.track(new THREE.BoxGeometry(0.2, 0.13, 0.08));
  const buckle = new THREE.Mesh(buckleGeo, mats.amberEmissive);
  buckle.position.set(0, 1.96, 0.25);
  group.add(buckle);

  // Articulated Upper Torso Group (breathing + natural command twist)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 2.02, 0);
  group.add(torsoGroup);

  // Slate-Olive Search-and-Rescue Field Jacket
  const chestGeo = reg.track(new THREE.BoxGeometry(0.96, 1.02, 0.5));
  const chest = new THREE.Mesh(chestGeo, jacketMat);
  chest.position.set(0, 0.51, 0);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Dark shoulder tactical yoke & reinforced pads
  const yokeGeo = reg.track(new THREE.BoxGeometry(1.04, 0.24, 0.53));
  const yoke = new THREE.Mesh(yokeGeo, jacketTrimMat);
  yoke.position.set(0, 0.92, 0);
  torsoGroup.add(yoke);

  // Center front storm-flap zipper placket
  const zipGeo = reg.track(new THREE.BoxGeometry(0.08, 0.96, 0.04));
  const zip = new THREE.Mesh(zipGeo, jacketTrimMat);
  zip.position.set(0, 0.5, 0.255);
  torsoGroup.add(zip);

  // Luminous Amber & Cyan SAR Chest Mission Patch + Reflective Strip
  const patchBackGeo = reg.track(new THREE.BoxGeometry(0.28, 0.22, 0.05));
  const patchBack = new THREE.Mesh(patchBackGeo, jacketTrimMat);
  patchBack.position.set(0.24, 0.68, 0.255);
  torsoGroup.add(patchBack);

  const patchAmberGeo = reg.track(new THREE.BoxGeometry(0.22, 0.08, 0.06));
  const patchAmber = new THREE.Mesh(patchAmberGeo, mats.amberEmissive);
  patchAmber.position.set(0.24, 0.72, 0.265);
  torsoGroup.add(patchAmber);

  const patchCyanGeo = reg.track(new THREE.BoxGeometry(0.22, 0.06, 0.06));
  const patchCyan = new THREE.Mesh(patchCyanGeo, mats.cyanEmissive);
  patchCyan.position.set(0.24, 0.63, 0.265);
  torsoGroup.add(patchCyan);

  // Left chest radio/SAR ID strip
  const idStripGeo = reg.track(new THREE.BoxGeometry(0.24, 0.09, 0.05));
  const idStrip = new THREE.Mesh(idStripGeo, mats.cyanEmissive);
  idStrip.position.set(-0.24, 0.68, 0.258);
  torsoGroup.add(idStrip);

  // Stand-up SAR jacket collar
  const collarGeo = reg.track(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 14, 1, true));
  const collar = new THREE.Mesh(collarGeo, jacketTrimMat);
  collar.position.set(0, 1.07, 0);
  torsoGroup.add(collar);

  // Neck
  const neckGeo = reg.track(new THREE.CylinderGeometry(0.135, 0.155, 0.24, 12));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 1.15, 0.01);
  torsoGroup.add(neck);

  // -------------------------------------------------------------------------
  // Head & Expressive Open 3D Face Group (ZERO Hair Occlusion on Front +Z!)
  // -------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.03);
  torsoGroup.add(headGroup);

  const headGeo = reg.track(new THREE.SphereGeometry(0.32, 20, 16));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.scale.set(0.95, 1.08, 0.96);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Back-tilted hair crown dome (thetaLength = 0.45 * PI <= 0.5 * PI, tilted backward -0.62 rad, z = -0.095)
  const hairCrownGeo = reg.track(
    new THREE.SphereGeometry(0.335, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.rotation.x = -0.62;
  hairCrown.position.set(0, 0.06, -0.095);
  headGroup.add(hairCrown);

  // Sculpted upper-crown tactical haircut ridge strictly above forehead (y >= 0.23, zero face cover)
  const hairCrestGeo = reg.track(new THREE.SphereGeometry(0.245, 14, 10));
  const hairCrest = new THREE.Mesh(hairCrestGeo, hairMat);
  hairCrest.scale.set(1.18, 0.42, 0.92);
  hairCrest.position.set(0, 0.285, -0.01);
  headGroup.add(hairCrest);

  // Rear nape hair cap strictly behind z <= -0.05
  const hairBackGeo = reg.track(
    new THREE.SphereGeometry(0.285, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
  );
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.rotation.x = -1.42;
  hairBack.position.set(0, -0.02, -0.13);
  headGroup.add(hairBack);

  // Side temple trim strictly behind the eyes
  const templeGeo = reg.track(new THREE.BoxGeometry(0.05, 0.16, 0.12));
  for (const side of [-1, 1]) {
    const temple = new THREE.Mesh(templeGeo, hairMat);
    temple.position.set(side * 0.28, 0.05, -0.05);
    headGroup.add(temple);
  }

  // Sculpted Ears
  const earGeo = reg.track(new THREE.SphereGeometry(0.065, 10, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.15, 0.85);
    ear.position.set(side * 0.295, -0.01, -0.01);
    headGroup.add(ear);
  }

  // 3D Expressive Eyes (White Sclera + Dark Iris + Pupil + Bright White Catchlights)
  const scleraGeo = reg.track(new THREE.SphereGeometry(0.048, 12, 10));
  const irisGeo = reg.track(new THREE.SphereGeometry(0.029, 10, 8));
  const pupilGeo = reg.track(new THREE.SphereGeometry(0.017, 8, 8));
  const catchGeo = reg.track(new THREE.SphereGeometry(0.01, 8, 8));

  const buildEye = (side: -1 | 1): THREE.Group => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.108, 0.032, 0.268);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.05, 0.92, 0.72);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.026);
    iris.scale.set(1.0, 1.0, 0.55);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0, 0, 0.037);
    pupil.scale.set(1.0, 1.0, 0.45);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.012, 0.013, 0.044);
    eyeGroup.add(catchlight);

    return eyeGroup;
  };

  const leftEyeGroup = buildEye(-1);
  const rightEyeGroup = buildEye(1);
  headGroup.add(leftEyeGroup);
  headGroup.add(rightEyeGroup);

  // Arched Expressive Eyebrows
  const browGeo = reg.track(new THREE.BoxGeometry(0.095, 0.022, 0.026));
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.108, 0.106, 0.278);
    brow.rotation.z = -side * 0.14;
    brow.rotation.y = side * 0.18;
    headGroup.add(brow);
  }

  // Sculpted 3D Nose
  const noseGeo = reg.track(new THREE.ConeGeometry(0.036, 0.095, 8));
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.028, 0.312);
  headGroup.add(nose);

  // Confident Warm Smiling Mouth
  const smileGeo = reg.track(new THREE.TorusGeometry(0.07, 0.0135, 8, 16, Math.PI * 0.72));
  const smile = new THREE.Mesh(smileGeo, lipMat);
  smile.position.set(0, -0.088, 0.278);
  smile.rotation.z = Math.PI + Math.PI * 0.14;
  smile.rotation.x = 0.22;
  headGroup.add(smile);

  const teethGeo = reg.track(new THREE.BoxGeometry(0.082, 0.018, 0.016));
  const teeth = new THREE.Mesh(teethGeo, catchlightMat);
  teeth.position.set(0, -0.132, 0.274);
  headGroup.add(teeth);

  // Tactical AR HUD Glasses (translucent cyan HUD lenses letting 3D eyes & catchlights shine cleanly!)
  const bridgeGeo = reg.track(new THREE.BoxGeometry(0.06, 0.018, 0.022));
  const bridge = new THREE.Mesh(bridgeGeo, mats.brushedTitanium);
  bridge.position.set(0, 0.048, 0.332);
  headGroup.add(bridge);

  const lensGeo = reg.track(new THREE.BoxGeometry(0.125, 0.082, 0.014));
  const topRimGeo = reg.track(new THREE.BoxGeometry(0.132, 0.016, 0.024));
  const templeArmGeo = reg.track(new THREE.BoxGeometry(0.016, 0.02, 0.34));
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(lensGeo, arLensMat);
    lens.position.set(side * 0.112, 0.034, 0.326);
    lens.rotation.y = side * 0.12;
    headGroup.add(lens);

    const rim = new THREE.Mesh(topRimGeo, mats.brushedTitanium);
    rim.position.set(side * 0.112, 0.078, 0.328);
    rim.rotation.y = side * 0.12;
    headGroup.add(rim);

    const arm = new THREE.Mesh(templeArmGeo, mats.brushedTitanium);
    arm.position.set(side * 0.225, 0.055, 0.17);
    arm.rotation.y = side * -0.18;
    headGroup.add(arm);
  }

  // Tactical Comms Headset (over-ear cups, rear-top headband, mic boom & glowing cyan status LED)
  const cupGeo = reg.track(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14));
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(cupGeo, jacketTrimMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.325, 0.0, -0.01);
    headGroup.add(cup);
  }

  const headbandGeo = reg.track(new THREE.TorusGeometry(0.328, 0.024, 8, 22, Math.PI));
  const headband = new THREE.Mesh(headbandGeo, jacketTrimMat);
  headband.position.set(0, 0.04, -0.03);
  headband.rotation.x = -0.14;
  headGroup.add(headband);

  const micBoomGeo = reg.track(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8));
  const micBoom = new THREE.Mesh(micBoomGeo, mats.brushedTitanium);
  micBoom.position.set(-0.22, -0.11, 0.17);
  micBoom.rotation.x = Math.PI / 2;
  micBoom.rotation.z = -0.58;
  headGroup.add(micBoom);

  const micTipGeo = reg.track(new THREE.SphereGeometry(0.028, 8, 8));
  const micTip = new THREE.Mesh(micTipGeo, jacketTrimMat);
  micTip.position.set(-0.11, -0.125, 0.315);
  headGroup.add(micTip);

  const commsLedGeo = reg.track(new THREE.SphereGeometry(0.026, 8, 8));
  const commsLed = new THREE.Mesh(commsLedGeo, mats.cyanEmissive);
  commsLed.position.set(0.36, 0.02, 0.03);
  headGroup.add(commsLed);

  // -------------------------------------------------------------------------
  // Left Articulated Arm + Rugged Dual-Stick UAV Ground Controller
  // -------------------------------------------------------------------------
  const leftShoulderPivot = new THREE.Group();
  leftShoulderPivot.position.set(-0.58, 0.88, 0.02);
  torsoGroup.add(leftShoulderPivot);

  const upperArmGeo = reg.track(new THREE.CylinderGeometry(0.12, 0.105, 0.62, 10));
  const foreArmGeo = reg.track(new THREE.CylinderGeometry(0.1, 0.088, 0.56, 10));
  const sleeveStripeGeo = reg.track(new THREE.CylinderGeometry(0.112, 0.112, 0.07, 10));
  const handGeo = reg.track(new THREE.SphereGeometry(0.095, 10, 8));

  const leftUpper = new THREE.Mesh(upperArmGeo, jacketMat);
  leftUpper.position.set(0, -0.28, 0);
  leftUpper.castShadow = true;
  leftShoulderPivot.add(leftUpper);

  const leftStripe = new THREE.Mesh(sleeveStripeGeo, mats.amberEmissive);
  leftStripe.position.set(0, -0.44, 0);
  leftShoulderPivot.add(leftStripe);

  const leftElbowGroup = new THREE.Group();
  leftElbowGroup.position.set(0, -0.58, 0);
  leftElbowGroup.rotation.x = -1.28;
  leftElbowGroup.rotation.z = 0.26;
  leftShoulderPivot.add(leftElbowGroup);

  const leftFore = new THREE.Mesh(foreArmGeo, jacketMat);
  leftFore.position.set(0, -0.25, 0);
  leftElbowGroup.add(leftFore);

  const leftHand = new THREE.Mesh(handGeo, gloveMat);
  leftHand.position.set(0, -0.54, 0);
  leftElbowGroup.add(leftHand);

  // Rugged UAV Ground Controller mounted in left hand
  const controllerGroup = new THREE.Group();
  controllerGroup.position.set(0.24, -0.54, 0.08);
  controllerGroup.rotation.x = 1.15;
  controllerGroup.rotation.z = -0.22;

  const ctrlBodyGeo = reg.track(new THREE.BoxGeometry(0.62, 0.36, 0.14));
  const ctrlBody = new THREE.Mesh(ctrlBodyGeo, jacketTrimMat);
  controllerGroup.add(ctrlBody);

  const ctrlScreenGeo = reg.track(new THREE.BoxGeometry(0.36, 0.22, 0.03));
  const ctrlScreen = new THREE.Mesh(ctrlScreenGeo, controllerLedMat);
  ctrlScreen.position.set(0, 0.03, 0.075);
  controllerGroup.add(ctrlScreen);

  const antGeo = reg.track(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 6));
  for (const ax of [-0.2, 0.2]) {
    const ant = new THREE.Mesh(antGeo, mats.brushedTitanium);
    ant.position.set(ax, 0.32, 0);
    ant.rotation.z = ax < 0 ? 0.15 : -0.15;
    controllerGroup.add(ant);
  }
  leftElbowGroup.add(controllerGroup);

  // -------------------------------------------------------------------------
  // Right Articulated Arm (Pointing Skyward Toward Ascending V-Formation Swarm)
  // -------------------------------------------------------------------------
  const rightShoulderPivot = new THREE.Group();
  rightShoulderPivot.position.set(0.58, 0.88, 0.02);
  torsoGroup.add(rightShoulderPivot);

  const rightUpper = new THREE.Mesh(upperArmGeo, jacketMat);
  rightUpper.position.set(0, -0.28, 0);
  rightUpper.castShadow = true;
  rightShoulderPivot.add(rightUpper);

  const rightStripe = new THREE.Mesh(sleeveStripeGeo, mats.cyanEmissive);
  rightStripe.position.set(0, -0.44, 0);
  rightShoulderPivot.add(rightStripe);

  const rightElbowGroup = new THREE.Group();
  rightElbowGroup.position.set(0, -0.58, 0);
  rightElbowGroup.rotation.x = -0.52;
  rightShoulderPivot.add(rightElbowGroup);

  const rightFore = new THREE.Mesh(foreArmGeo, jacketMat);
  rightFore.position.set(0, -0.25, 0);
  rightElbowGroup.add(rightFore);

  const rightHand = new THREE.Mesh(handGeo, gloveMat);
  rightHand.position.set(0, -0.54, 0);
  rightElbowGroup.add(rightHand);

  // Extended pointing finger silhouette
  const pointerGeo = reg.track(new THREE.CylinderGeometry(0.024, 0.028, 0.16, 8));
  const pointerFinger = new THREE.Mesh(pointerGeo, gloveMat);
  pointerFinger.position.set(0, -0.66, 0.02);
  rightElbowGroup.add(pointerFinger);

  return {
    group,
    parts: {
      torsoGroup,
      headGroup,
      leftEyeGroup,
      rightEyeGroup,
      leftShoulderPivot,
      rightShoulderPivot,
      controllerLedMat,
      arLensMat,
    },
  };
}

/**
 * Builds one Hero Sculpted Quadcopter SAR Drone with:
 * - Faceted carbon/titanium avionics airframe + SAR rescue orange/emerald trim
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

  // Faceted central avionics body
  const hullGeo = reg.track(new THREE.CylinderGeometry(0.62, 0.78, 0.44, 6));
  const hull = new THREE.Mesh(hullGeo, mats.obsidianMetal);
  hull.castShadow = true;
  group.add(hull);

  // High-vis SAR rescue dorsal canopy stripe
  const dorsalGeo = reg.track(new THREE.BoxGeometry(0.54, 0.18, 1.12));
  const dorsal = new THREE.Mesh(dorsalGeo, mats.amberEmissive);
  dorsal.position.set(0, 0.28, 0);
  group.add(dorsal);

  const uwbDomeGeo = reg.track(new THREE.SphereGeometry(0.24, 12, 8));
  const uwbDome = new THREE.Mesh(uwbDomeGeo, mats.brushedTitanium);
  uwbDome.position.set(0, 0.36, -0.14);
  group.add(uwbDome);

  // Underslung EO/IR thermal gimbal & landing skids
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

  // 4 X-Frame Carbon Arms + Shrouds + Motors + Nav LED Pods + Spinning Propellers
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

  // Downward Volumetric LiDAR Searchlight Cone (high-visibility cyan-emerald volumetric sweep + scan ring)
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
 * Builds the complete Wave 18 Living World 3D Ensemble for Stratos Alpine Swarm:
 * 1. Illuminated Mobile Ground Control Station (GCS) Launch Pad grounded on SE alpine ridge
 * 2. Sculpted 3D Tactical Airspace Swarm Commander + Illuminated Procedural Boids/CBF Radar Console
 * 3. 3 Hero Sculpted Quadcopter SAR Drones with spinning rotors & downward volumetric LiDAR cones
 * 4. Autonomous No-Fly / RF-Jamming Intrusion Ring (Phase 3 CBF Evade)
 * 5. Emerald SAR Target Survivor Beacon & Safe RTB Crown (Phase 4 Target & RTB)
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
  // 1. Illuminated Mobile Ground Control Station (GCS) Launch Pad Overlook
  // -------------------------------------------------------------------------
  const gcsPadGroup = new THREE.Group();
  gcsPadGroup.name = 'mobile-gcs-launch-pad';
  gcsPadGroup.position.set(GCS_PAD_WORLD_XZ[0], gcsDeckWorldY, GCS_PAD_WORLD_XZ[1]);
  rootGroup.add(gcsPadGroup);

  // Cool alpine aerospace reinforced slate-concrete foundation (zero floating gaps!)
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
      color: 0x1e2b27,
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

  const foundationGeo = reg.track(new THREE.CylinderGeometry(6.8, 8.2, 12.0, 8));
  const foundation = new THREE.Mesh(foundationGeo, gcsFoundationMat);
  foundation.position.set(0, -6.0, 0);
  foundation.receiveShadow = true;
  foundation.castShadow = true;
  gcsPadGroup.add(foundation);

  // Upper beveled dark brushed-titanium tactical GCS deck + glowing perimeter edge ring
  const deckGeo = reg.track(new THREE.CylinderGeometry(6.55, 6.85, 0.28, 8));
  const deck = new THREE.Mesh(deckGeo, gcsDeckMat);
  deck.position.set(0, 0.08, 0);
  deck.receiveShadow = true;
  gcsPadGroup.add(deck);

  // Vivid saturated beacon material (avoids ACES Filmic white desaturation!)
  const padBeaconMat = reg.track(
    new THREE.MeshBasicMaterial({
      color: COLOR_EMERALD_HEX,
      side: THREE.DoubleSide,
    }),
  );

  // Glowing perimeter tactical LED trim band around GCS overlook rim
  const deckTrimGeo = reg.track(new THREE.TorusGeometry(6.62, 0.09, 8, 8));
  deckTrimGeo.rotateX(Math.PI / 2);
  deckTrimGeo.rotateY(Math.PI / 8);
  const deckTrim = new THREE.Mesh(deckTrimGeo, padBeaconMat);
  deckTrim.position.set(0, 0.22, 0);
  gcsPadGroup.add(deckTrim);

  const bollardGeo = reg.track(new THREE.CylinderGeometry(0.11, 0.15, 0.72, 8));
  const bollardCapGeo = reg.track(new THREE.SphereGeometry(0.13, 8, 8));
  for (let b = 0; b < 6; b++) {
    const ang = (b * Math.PI * 2) / 6 + 0.35;
    const bx = Math.cos(ang) * 5.85;
    const bz = Math.sin(ang) * 5.85;
    const bollard = new THREE.Mesh(bollardGeo, mats.brushedTitanium);
    bollard.position.set(bx, 0.56, bz);
    gcsPadGroup.add(bollard);

    const cap = new THREE.Mesh(bollardCapGeo, padBeaconMat);
    cap.position.set(bx, 0.96, bz);
    gcsPadGroup.add(cap);
  }

  // Mobile GCS Launch Pad Glowing Beacon Ring (left-forward of deck, zero overlap with console/commander)
  const [lxOff, lzOff] = GCS_LAUNCH_LOCAL_OFFSET;
  const launchPadPlateGeo = reg.track(new THREE.CylinderGeometry(2.68, 2.84, 0.14, 24));
  const launchPadPlate = new THREE.Mesh(launchPadPlateGeo, gcsPadApronMat);
  launchPadPlate.position.set(lxOff, 0.22, lzOff);
  launchPadPlate.receiveShadow = true;
  gcsPadGroup.add(launchPadPlate);

  const outerRingGeo = reg.track(new THREE.RingGeometry(2.14, 2.58, 32));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerBeaconRing = new THREE.Mesh(outerRingGeo, padBeaconMat);
  outerBeaconRing.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(outerBeaconRing);

  const innerRingGeo = reg.track(new THREE.RingGeometry(1.06, 1.28, 24));
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerBeaconRing = new THREE.Mesh(innerRingGeo, padBeaconMat);
  innerBeaconRing.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(innerBeaconRing);

  // High-contrast stenciled "H" launch markings on pad
  const hBarLongGeo = reg.track(new THREE.BoxGeometry(0.24, 0.04, 1.65));
  const hBarCrossGeo = reg.track(new THREE.BoxGeometry(1.12, 0.04, 0.24));
  for (const hx of [-0.52, 0.52]) {
    const bar = new THREE.Mesh(hBarLongGeo, mats.amberEmissive);
    bar.position.set(lxOff + hx, 0.31, lzOff);
    gcsPadGroup.add(bar);
  }
  const hCross = new THREE.Mesh(hBarCrossGeo, mats.amberEmissive);
  hCross.position.set(lxOff, 0.31, lzOff);
  gcsPadGroup.add(hCross);

  // Rugged battery & UAV transport pelicases + Rear UWB Telemetry Whip Antenna Mast
  const caseGeo = reg.track(new THREE.BoxGeometry(1.35, 0.62, 0.88));
  const caseA = new THREE.Mesh(caseGeo, mats.obsidianMetal);
  caseA.position.set(3.4, 0.52, -1.8);
  caseA.rotation.y = -0.35;
  caseA.castShadow = true;
  gcsPadGroup.add(caseA);

  const caseLatchGeo = reg.track(new THREE.BoxGeometry(1.38, 0.08, 0.14));
  const caseLatch = new THREE.Mesh(caseLatchGeo, mats.amberEmissive);
  caseLatch.position.set(3.4, 0.68, -1.4);
  caseLatch.rotation.y = -0.35;
  gcsPadGroup.add(caseLatch);

  const mastGeo = reg.track(new THREE.CylinderGeometry(0.08, 0.14, 5.2, 8));
  const mast = new THREE.Mesh(mastGeo, mats.brushedTitanium);
  mast.position.set(4.1, 2.8, -3.4);
  mast.castShadow = true;
  gcsPadGroup.add(mast);

  const mastHeadGeo = reg.track(new THREE.OctahedronGeometry(0.32, 1));
  const mastHead = new THREE.Mesh(mastHeadGeo, mats.cyanEmissive);
  mastHead.position.set(4.1, 5.55, -3.4);
  gcsPadGroup.add(mastHead);

  // Rising Emerald Safe RTB Crown over the Mobile GCS Launch Pad (Phase 4)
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
    const rGeo = reg.track(new THREE.TorusGeometry(2.65 - k * 0.32, 0.085, 8, 28));
    rGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(rGeo, rtbCrownMat);
    ring.position.y = 0.8 + k * 1.45;
    padRtbCrownGroup.add(ring);
    padRtbRings.push(ring);
  }
  gcsPadGroup.add(padRtbCrownGroup);

  // -------------------------------------------------------------------------
  // 2. Sculpted 3D Commander + Illuminated Procedural Boids/CBF Radar Console
  // -------------------------------------------------------------------------
  const commanderBuilt = buildSwarmCommanderRig(reg, mats);
  // Placed cleanly on the right-front deck terrace facing 3/4 toward camera with open bright face!
  commanderBuilt.group.position.set(2.8, 0.22, 0.25);
  commanderBuilt.group.rotation.y = 0.08;
  gcsPadGroup.add(commanderBuilt.group);

  const radarConsole = createRadarConsoleRig(reg, mats);
  radarConsole.group.position.set(0.35, 0.22, 2.05);
  radarConsole.group.rotation.y = 0.3;
  gcsPadGroup.add(radarConsole.group);

  // -------------------------------------------------------------------------
  // 3. Three Hero Sculpted Quadcopter SAR Drones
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
  // 4. Autonomous No-Fly / RF-Jamming Intrusion Ring (Phase 3: CBF Evade)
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

  // Outer Ice-Cyan Control Barrier Function Safe Perimeter Ring (R + safety margin)
  const cbfSafeRing = new THREE.Mesh(
    reg.track(
      new THREE.TorusGeometry(CBF_HAZARD_RADIUS_M + CBF_SAFETY_MARGIN_M, 0.22, 8, 48),
    ),
    cbfSafeEnvelopeMat,
  );
  cbfSafeRing.rotation.x = Math.PI / 2;
  cbfHazardGroup.add(cbfSafeRing);

  // Ground warning ring directly beneath CBF Intrusion Zone
  const cbfGroundY = Math.max(1.0, sampleAlpineCanyonHeight(CBF_HAZARD_CENTER[0], CBF_HAZARD_CENTER[2]));
  const cbfGroundRing = new THREE.Mesh(
    reg.track(new THREE.RingGeometry(CBF_HAZARD_RADIUS_M - 0.8, CBF_HAZARD_RADIUS_M + 0.8, 36)),
    cbfRingCrimsonMat,
  );
  cbfGroundRing.rotation.x = -Math.PI / 2;
  cbfGroundRing.position.set(0, cbfGroundY - CBF_HAZARD_CENTER[1] + 0.45, 0);
  cbfHazardGroup.add(cbfGroundRing);

  // -------------------------------------------------------------------------
  // 5. Emerald SAR Survivor Beacon & Safe RTB Lock Crown (Phase 4)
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

  // Vertical Emerald Target Lock Beam & Rotating Precision Lock Crown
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

  // Pre-allocated animation state (ZERO per-frame object allocations!)
  let lastConsoleDrawSec = -10;
  let lastDrawnPhase: SwarmActivityPhaseId | null = null;
  const rotorAngles: [number, number, number] = [0, 1.1, 2.2];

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

  const update = (
    frame: Readonly<SwarmActivityFrame>,
    dt: number,
    motionScale: number,
  ): void => {
    const t = frame.elapsedSec;

    // 1. Update Commander articulation, natural breathing, blinking & skyward pointing gesture
    const cmd = frame.commander;
    const cp = commanderBuilt.parts;
    cp.torsoGroup.position.y = 2.02 + cmd.breathingY;
    cp.torsoGroup.rotation.y = cmd.torsoTwistRad;

    cp.headGroup.rotation.y = cmd.headYawRad;
    cp.headGroup.rotation.x = -cmd.headPitchRad;

    const eyeScaleY = Math.max(0.08, 1.0 - cmd.blinkClosed * 0.92);
    cp.leftEyeGroup.scale.y = eyeScaleY;
    cp.rightEyeGroup.scale.y = eyeScaleY;

    // Left arm holds rugged dual-stick UAV controller steady in front
    cp.leftShoulderPivot.rotation.x = -cmd.leftArmRaiseRad;
    cp.leftShoulderPivot.rotation.z = -0.18;

    // Right arm raises boldly & points skyward toward the V-formation swarm / SAR drones!
    cp.rightShoulderPivot.rotation.x = -cmd.rightArmPointElevRad - 0.85;
    cp.rightShoulderPivot.rotation.z = 0.28 + cmd.rightArmSweepRad;

    cp.controllerLedMat.emissiveIntensity = 1.05 + cmd.controllerLedPulse * 0.75;
    cp.arLensMat.emissiveIntensity = frame.cbfHazard.active ? 1.15 : 0.72;

    // 2. Update Mobile GCS Launch Pad glowing beacon ring & Phase 4 Safe RTB Crown
    const padHex = getPadBeaconHex(frame.padBeaconMode);
    padBeaconMat.color.setHex(padHex);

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

    // 3. Update 3 Hero Sculpted Quadcopter SAR Drones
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

    // 4. Update Autonomous CBF No-Fly / RF-Jamming Intrusion Ring (Phase 3)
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

    // 5. Update Emerald SAR Survivor Beacon & Target Lock Crown (Phase 4)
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

    // 6. Throttled procedural CanvasTexture redraw for Illuminated Boids/CBF Radar Console
    if (lastDrawnPhase !== frame.phase || t - lastConsoleDrawSec >= 0.16) {
      lastDrawnPhase = frame.phase;
      lastConsoleDrawSec = t;
      radarConsole.draw(frame);
    }
  };

  return {
    rootGroup,
    gcsPadGroup,
    commanderGroup: commanderBuilt.group,
    gcsDeckWorldY,
    sarTargetGroundY,
    gcsWorldAnchor: [GCS_PAD_WORLD_XZ[0], gcsDeckWorldY + 3.2, GCS_PAD_WORLD_XZ[1]],
    update,
  };
}
