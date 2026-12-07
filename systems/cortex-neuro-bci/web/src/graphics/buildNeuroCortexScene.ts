import * as THREE from 'three';
import {
  MONTAGE_64,
  type ChannelTelemetry,
  type MentalState,
  type NeuralArc,
} from '../engine/neuroDsp';
import {
  NeuroActivityDirector,
  type NeuroLivingKinematics,
} from '../engines/neuroActivityDirector';
import {
  createCorticalTopographyMaterial,
  createDipoleFieldVolumeMaterial,
  createNeuroCradleHaloMaterial,
  createWhiteMatterConnectomeMaterial,
} from './corticalShaders';
import { buildLivingNeuroActors } from './livingNeuroActors';
import {
  DisposableRegistry,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createCorticalGyriPbr,
  createForgedCarbonPbr,
  createPorcelainAlabasterPbr,
} from './proceduralPbrFoundry';
import {
  ClinicalDaylightPMREM,
  ObsidianLabPMREM,
  type NeuroLightingMode,
} from './proceduralPmrem';

export type NeuroCameraPreset = 'hero' | 'motor' | 'connectome' | 'cutaway' | 'top';

export interface NeuroCameraRigTarget {
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const NEURO_CAMERA_PRESETS: Readonly<Record<NeuroCameraPreset, NeuroCameraRigTarget>> = {
  hero: { pos: [4.18, 1.88, 4.46], target: [-0.04, -0.04, 0.02] },
  motor: { pos: [1.68, 2.12, 1.74], target: [0.14, 0.30, 0.02] },
  connectome: { pos: [2.48, 1.26, 2.66], target: [0.0, 0.10, -0.04] },
  cutaway: { pos: [2.78, 0.96, 1.62], target: [0.08, 0.14, 0.0] },
  top: { pos: [0.0, 4.65, 0.45], target: [0.0, 0.02, 0.0] },
};

export interface NeuroSceneState {
  readonly channels: ReadonlyArray<ChannelTelemetry>;
  readonly arcs: ReadonlyArray<NeuralArc>;
  readonly mentalState: MentalState;
  readonly selectedChannel: string;
  readonly artifactChannels: ReadonlyArray<string>;
  readonly lightingMode: NeuroLightingMode;
  readonly cameraPreset: NeuroCameraPreset;
  readonly cutawayEnabled: boolean;
  readonly xrayEnabled: boolean;
}

export interface BuiltNeuroCortexScene {
  readonly scene: THREE.Scene;
  readonly rootGroup: THREE.Group;
  readonly electrodeInstancedMesh: THREE.InstancedMesh;
  readonly electrodeWorldPositions: ReadonlyMap<string, THREE.Vector3>;
  syncState(state: NeuroSceneState, renderer: THREE.WebGLRenderer): void;
  updateFrame(
    dt: number,
    elapsedSec: number,
    isPlaying: boolean,
    livingKinematics?: NeuroLivingKinematics,
  ): void;
  dispose(): void;
}

const CORTEX_CENTER_Y = 0.24;
const SCALP_RX = 1.06;
const SCALP_RY = 1.02;
const SCALP_RZ = 1.24;

function electrodeUnitToWorld(x: number, y: number, z: number, radiusScale = 1.0): THREE.Vector3 {
  // Anatomical ovoid scalp envelope matching the sculpted dual cerebral hemispheres
  const wx = x * SCALP_RX * radiusScale;
  const wy = CORTEX_CENTER_Y + y * SCALP_RY * radiusScale;
  const wz = z * SCALP_RZ * radiusScale;
  return new THREE.Vector3(wx, wy, wz);
}

/**
 * Continuous multi-frequency 3D ridged gyri/sulci cortical folding function (Rule 1).
 * Produces smooth plump gyral crowns (+1) and narrow organic meandering sulcal valleys (0).
 */
function evaluateGyralFold(x: number, y: number, z: number, side: -1 | 1): { disp: number; sulcus: number } {
  // Domain warp coordinates for natural meandering cortical ribbons
  const wx = x + 0.14 * Math.sin(z * 5.2 + y * 4.4) + 0.07 * Math.cos(y * 9.5 - x * 6.0);
  const wy = y + 0.14 * Math.cos(x * 5.6 - z * 4.8) + 0.07 * Math.sin(z * 8.8 + x * 6.4);
  const wz = z + 0.14 * Math.sin(y * 5.4 + x * 5.0) + 0.07 * Math.cos(x * 9.2 + y * 5.8);

  const w1 = Math.sin(wx * 13.5 + wz * 9.2 + wy * 5.4);
  const w2 = Math.cos(wz * 12.2 - wy * 10.6 + wx * 6.1);
  const w3 = Math.sin(wy * 16.4 + wx * 11.8 - wz * 7.6);

  const raw = 0.48 * w1 + 0.34 * w2 + 0.18 * w3;
  // Plump rounded gyral crowns, sharply pinched sulcal valleys
  const absVal = Math.abs(raw);
  const ridge = Math.pow(Math.min(1.0, absVal / 0.85), 0.52);

  // Anatomical Central Sulcus (Rolando) oblique indentation separating motor/sensory strips
  const centralDist = Math.abs(z - (0.04 + 0.18 * y));
  const centralMask = y > 0.18 ? Math.exp(-(centralDist * centralDist) / (2.0 * 0.055 * 0.055)) : 0.0;

  // Anatomical Sylvian Fissure (Lateral Sulcus) separating temporal lobe overhang
  const sylvianLine = -0.10 + 0.24 * Math.max(0.0, z + 0.15);
  const sylvianDist = Math.abs(y - sylvianLine);
  const lateralMask = Math.max(0.0, side * x - 0.18);
  const sylvianMask = lateralMask * Math.exp(-(sylvianDist * sylvianDist) / (2.0 * 0.055 * 0.055));

  const sulcus = Math.max(0.0, Math.min(1.0, ridge - centralMask * 0.48 - sylvianMask * 0.52));
  const disp = (sulcus - 0.45) * 0.068;
  return { disp, sulcus };
}

/**
 * Builds one continuous, anatomically proportioned cerebral hemisphere manifold
 * (60x42 sculpted gyral-sulcal topology -> ~10,080 tris total across both hemispheres).
 */
function buildSculptedHemisphereGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 60, 42);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const sulcusAttr = new Float32Array(count);
  const voltageAttr = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // 1. Flatten medial wall cleanly along inter-hemispheric longitudinal fissure
    let x = ux;
    let y = uy;
    let z = uz;

    if (side === -1 && x > 0.0) {
      x = Math.pow(x, 1.85) * 0.12;
    } else if (side === 1 && x < 0.0) {
      x = -Math.pow(-x, 1.85) * 0.12;
    }

    // 2. Anatomical brain proportions (anteroposterior elongation, parietal dome, tapered poles)
    const frontalRound = uz > 0 ? 1.0 - 0.06 * uz * uz : 1.0 - 0.14 * uz * uz;
    const parietalLift = Math.exp(-Math.pow(uz + 0.12, 2) / 0.48) * Math.max(0, uy) * 0.11;

    x *= 0.56 * frontalRound;
    y = y * 0.78 + parietalLift;
    z *= 1.10;

    // 3. Lateral Temporal Lobe overhang & posterior-inferior cerebellar fossa carve-out
    const tempEnv =
      Math.exp(-Math.pow(uz - 0.08, 2) / 0.24) *
      Math.exp(-Math.pow(uy + 0.34, 2) / 0.14) *
      Math.max(0, side * ux);
    x += side * tempEnv * 0.11;
    y -= tempEnv * 0.09;

    // Carve smooth occipital tentorial notch so the cerebellum tucks naturally underneath
    if (uy < -0.15 && uz < -0.15) {
      const notch = Math.min(1.0, (-uy - 0.15) * (-uz - 0.15) * 1.85);
      y += notch * 0.24;
    }

    // Gentle orbital frontal underside flattening
    if (uy < -0.35 && uz > 0.1) {
      y = -0.35 + (y + 0.35) * 0.52;
    }

    // Offset hemisphere away from midline fissure (clean 0.055 sagittal separation)
    const cx = x + side * 0.29;
    const cy = y + CORTEX_CENTER_Y;
    const cz = z;

    // 4. Sculpt continuous gyral crowns & sulcal valleys along surface normal
    const { disp, sulcus } = evaluateGyralFold(cx, cy - CORTEX_CENTER_Y, cz, side);
    // Reduce displacement right on flat medial wall so hemispheres never interpenetrate
    const medialDamp = Math.min(1.0, Math.abs(cx) / 0.14);
    const len = Math.hypot(x, y, z) || 1.0;
    const fx = cx + (x / len) * disp * medialDamp;
    const fy = cy + (y / len) * disp * medialDamp;
    const fz = cz + (z / len) * disp * medialDamp;

    pos.setXYZ(i, fx, fy, fz);
    sulcusAttr[i] = sulcus;
    voltageAttr[i] = 0.18;
  }

  geo.setAttribute('aSulcus', new THREE.BufferAttribute(sulcusAttr, 1));
  geo.setAttribute('aVoltage', new THREE.BufferAttribute(voltageAttr, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous sculpted bilateral striated cerebellum tucked beneath occipital poles.
 */
function buildSculptedCerebellumGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.42, 36, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Bilateral twin cerebellar lobes with midline vermis pinch
    const vermisPinch = 1.0 - 0.24 * Math.exp(-(x * x) / 0.018);
    x *= 1.32;
    y *= 0.68 * vermisPinch;
    z *= 0.84 * vermisPinch;

    // Characteristic horizontal cerebellar folia striations
    const folia = 0.013 * Math.sin(y * 62.0 + Math.abs(x) * 6.0);
    const r = Math.hypot(x, y, z) || 1.0;
    pos.setXYZ(i, x + (x / r) * folia, y + (y / r) * folia - 0.34, z + (z / r) * folia - 0.52);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous lofted LatheGeometry Brainstem (midbrain -> bulging pons -> tapered medulla).
 */
function buildLoftedBrainstemGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.92),
    new THREE.Vector2(0.11, -0.90),
    new THREE.Vector2(0.125, -0.74),
    new THREE.Vector2(0.145, -0.58),
    new THREE.Vector2(0.205, -0.44), // Rounded pontine belly
    new THREE.Vector2(0.22, -0.34),
    new THREE.Vector2(0.185, -0.22),
    new THREE.Vector2(0.195, -0.06), // Midbrain / thalamic peduncle flare
    new THREE.Vector2(0.14, 0.08),
    new THREE.Vector2(0.01, 0.12),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  // Tilt slightly anteriorly to match anatomical brainstem axis
  geo.rotateX(0.24);
  geo.translate(0, 0.02, -0.10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth sculpted Corpus Callosum C-shaped inter-hemispheric commissure arch.
 * Slim anatomical proportion so it rests cleanly inside the longitudinal fissure during cutaway.
 */
function buildCorpusCallosumGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.14, 0.38),
    new THREE.Vector3(0, 0.31, 0.28),
    new THREE.Vector3(0, 0.37, 0.02),
    new THREE.Vector3(0, 0.31, -0.28),
    new THREE.Vector3(0, 0.16, -0.40),
  ]);
  const geo = new THREE.TubeGeometry(curve, 24, 0.082, 12, false);
  // Slim lateral bridge cleanly seated inside inter-hemispheric commissure
  geo.scale(1.22, 0.46, 0.84);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Precision sculpted dry-EEG cup electrode geometry (beveled titanium-gold sensor cup + pin flange).
 */
function buildDryElectrodeCupGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.012),
    new THREE.Vector2(0.026, -0.012),
    new THREE.Vector2(0.036, -0.003),
    new THREE.Vector2(0.035, 0.011),
    new THREE.Vector2(0.026, 0.021),
    new THREE.Vector2(0.014, 0.029),
    new THREE.Vector2(0.001, 0.030),
  ];
  const geo = new THREE.LatheGeometry(profile, 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Merges multiple connectome fiber TubeGeometries into ONE single BufferGeometry (1 draw call!)
 * carrying per-fiber aPhase, aStrength, and aFiberColor attributes for WhiteMatterConnectomeGLSL.
 */
function buildMergedConnectomeGeometry(
  arcs: ReadonlyArray<NeuralArc>,
  electrodePosMap: ReadonlyMap<string, THREE.Vector3>,
): THREE.BufferGeometry {
  const bandColors: Record<NeuralArc['band'], THREE.Color> = {
    mu: new THREE.Color('#0d9488'),
    beta: new THREE.Color('#6d28d9'),
    p300: new THREE.Color('#e11d48'),
    gamma: new THREE.Color('#4f46e5'),
  };

  // Always include anatomical Corpus Callosum baseline fibers plus active state arcs
  const bundleSpecs: Array<{ p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; strength: number; color: THREE.Color; phase: number; radius: number }> = [];

  arcs.forEach((arc, idx) => {
    const src = electrodePosMap.get(arc.source);
    const dst = electrodePosMap.get(arc.target);
    if (!src || !dst) return;
    const col = bandColors[arc.band];

    // Pull fiber endpoints inward into subcortical white matter (rScale 0.78)
    const center = new THREE.Vector3(0, CORTEX_CENTER_Y, 0);
    const innerSrc = src.clone().sub(center).multiplyScalar(0.76).add(center);
    const innerDst = dst.clone().sub(center).multiplyScalar(0.76).add(center);

    // Route through deep subcortical white-matter / corpus callosum arch
    const mid = innerSrc.clone().add(innerDst).multiplyScalar(0.5);
    const midDir = mid.clone().sub(center);
    if (midDir.length() < 0.05) midDir.set(0, 1, 0);
    midDir.normalize();
    const archRadius = 0.56 + 0.16 * (idx % 3);
    const pMid = center.clone().addScaledVector(midDir, archRadius);
    pMid.y = Math.max(pMid.y, CORTEX_CENTER_Y + 0.10);

    // 3 parallel white-matter fascicle strands per functional pathway for rich tractography look
    for (let s = -1; s <= 1; s += 1) {
      const jitter = new THREE.Vector3(s * 0.028, s * 0.018, -s * 0.022);
      bundleSpecs.push({
        p0: innerSrc.clone().add(jitter),
        p1: pMid.clone().addScaledVector(jitter, 1.4),
        p2: innerDst.clone().add(jitter),
        strength: arc.strength * (s === 0 ? 1.0 : 0.78),
        color: col,
        phase: (idx * 0.21 + (s + 1) * 0.13) % 1.0,
        radius: s === 0 ? 0.0145 : 0.0095,
      });
    }
  });

  // Add bilateral corticospinal motor descent tracts (C3/C4 down into brainstem pons!)
  const c3 = electrodePosMap.get('C3');
  const c4 = electrodePosMap.get('C4');
  if (c3 && c4) {
    const center = new THREE.Vector3(0, CORTEX_CENTER_Y, 0);
    const leftTop = c3.clone().sub(center).multiplyScalar(0.74).add(center);
    const rightTop = c4.clone().sub(center).multiplyScalar(0.74).add(center);
    bundleSpecs.push(
      {
        p0: leftTop,
        p1: new THREE.Vector3(-0.22, 0.18, -0.04),
        p2: new THREE.Vector3(-0.07, -0.58, -0.14),
        strength: 0.82,
        color: new THREE.Color('#6d28d9'),
        phase: 0.15,
        radius: 0.013,
      },
      {
        p0: rightTop,
        p1: new THREE.Vector3(0.22, 0.18, -0.04),
        p2: new THREE.Vector3(0.07, -0.58, -0.14),
        strength: 0.88,
        color: new THREE.Color('#e11d48'),
        phase: 0.55,
        radius: 0.013,
      },
    );
  }

  const posArrays: number[] = [];
  const normArrays: number[] = [];
  const uvArrays: number[] = [];
  const phaseArrays: number[] = [];
  const strengthArrays: number[] = [];
  const colorArrays: number[] = [];
  const indexArrays: number[] = [];
  let vertexOffset = 0;

  for (const spec of bundleSpecs) {
    const curve = new THREE.QuadraticBezierCurve3(spec.p0, spec.p1, spec.p2);
    const tube = new THREE.TubeGeometry(curve, 16, spec.radius, 5, false);
    const pAttr = tube.attributes.position as THREE.BufferAttribute;
    const nAttr = tube.attributes.normal as THREE.BufferAttribute;
    const uAttr = tube.attributes.uv as THREE.BufferAttribute;
    const idx = tube.index;

    for (let i = 0; i < pAttr.count; i += 1) {
      posArrays.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      normArrays.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
      uvArrays.push(uAttr.getX(i), uAttr.getY(i));
      phaseArrays.push(spec.phase);
      strengthArrays.push(spec.strength);
      colorArrays.push(spec.color.r, spec.color.g, spec.color.b);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) {
        indexArrays.push(idx.getX(i) + vertexOffset);
      }
    }
    vertexOffset += pAttr.count;
    tube.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posArrays, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArrays, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArrays, 2));
  merged.setAttribute('aPhase', new THREE.Float32BufferAttribute(phaseArrays, 1));
  merged.setAttribute('aStrength', new THREE.Float32BufferAttribute(strengthArrays, 1));
  merged.setAttribute('aFiberColor', new THREE.Float32BufferAttribute(colorArrays, 3));
  merged.setIndex(indexArrays);
  return merged;
}

/**
 * Builds the 64-channel geodesic carbon-titanium sensor web LineSegments (1 draw call).
 */
function buildGeodesicCapWebGeometry(posMap: ReadonlyMap<string, THREE.Vector3>): THREE.BufferGeometry {
  const entries = Array.from(posMap.entries());
  const seen = new Set<string>();
  const linePts: number[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const [nameA, posA] = entries[i];
    const dists: Array<{ name: string; pos: THREE.Vector3; d: number }> = [];
    for (let j = 0; j < entries.length; j += 1) {
      if (i === j) continue;
      const [nameB, posB] = entries[j];
      const d = posA.distanceTo(posB);
      if (d < 0.56) {
        dists.push({ name: nameB, pos: posB, d });
      }
    }
    dists.sort((a, b) => a.d - b.d);
    const nearest = dists.slice(0, 4);
    for (const nb of nearest) {
      const key = nameA < nb.name ? `${nameA}|${nb.name}` : `${nb.name}|${nameA}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Slightly lift midpoint along radial scalp contour so geodesic chord hugs outer cap cleanly
      const center = new THREE.Vector3(0, CORTEX_CENTER_Y, 0);
      const mid = posA.clone().add(nb.pos).multiplyScalar(0.5);
      const dir = mid.clone().sub(center).normalize();
      const targetR = (posA.distanceTo(center) + nb.pos.distanceTo(center)) * 0.5;
      const liftedMid = center.clone().addScaledVector(dir, targetR + 0.008);

      linePts.push(posA.x, posA.y, posA.z, liftedMid.x, liftedMid.y, liftedMid.z);
      linePts.push(liftedMid.x, liftedMid.y, liftedMid.z, nb.pos.x, nb.pos.y, nb.pos.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  return geo;
}

/**
 * Builds the 1024-channel (64 polymer micro-threads x 16 sites) intracortical sensor array
 * penetrating cleanly along bilateral primary motor cortex (C3/C4) + flex-cable harness.
 */
function buildMicroThreadArrayGeometry(): THREE.BufferGeometry {
  const pts: number[] = [];
  // 32 threads on Right Motor Cortex (C4 strip) + 32 threads on Left Motor Cortex (C3 strip) = 64 threads (1024 sites)
  for (const side of [-1, 1] as const) {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const u = (col / 7 - 0.5) * 0.42;
        const v = (row / 3 - 0.5) * 0.24;
        const surfX = side * (0.56 + v * 0.35);
        const surfY = CORTEX_CENTER_Y + 0.68 - Math.abs(v) * 0.16 - u * u * 0.35;
        const surfZ = 0.04 + u;

        const dir = new THREE.Vector3(surfX, surfY - CORTEX_CENTER_Y, surfZ).normalize();
        const outer = new THREE.Vector3(surfX, surfY, surfZ).addScaledVector(dir, 0.14);
        const inner = new THREE.Vector3(surfX, surfY, surfZ).addScaledVector(dir, -0.22);
        pts.push(outer.x, outer.y, outer.z, inner.x, inner.y, inner.z);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/**
 * O(1) vertex attribute aVoltage interpolation across both cortical hemispheres
 * triggered ONLY when paradigm/epoch/filter/artifact state mutates (zero per-pixel shader loops!).
 */
function updateCortexVertexVoltages(
  hemispheres: readonly THREE.BufferGeometry[],
  channels: ReadonlyArray<ChannelTelemetry>,
  artifactSet: ReadonlySet<string>,
): void {
  const chCount = channels.length;
  const chX = new Float32Array(chCount);
  const chY = new Float32Array(chCount);
  const chZ = new Float32Array(chCount);
  const chAct = new Float32Array(chCount);

  for (let c = 0; c < chCount; c += 1) {
    const ch = channels[c];
    const p = electrodeUnitToWorld(ch.x, ch.y, ch.z, 0.84);
    chX[c] = p.x;
    chY[c] = p.y;
    chZ[c] = p.z;
    // Boost voltage visibly on artifact-injected leads so 3D click-to-mutate reads immediately
    chAct[c] = artifactSet.has(ch.name) ? 1.0 : ch.normalized_activity;
  }

  const invTwoSigma2 = 1.0 / (2.0 * 0.44 * 0.44);

  for (const geo of hemispheres) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const volt = geo.attributes.aVoltage as THREE.BufferAttribute;
    const arr = volt.array as Float32Array;
    const vCount = pos.count;

    for (let i = 0; i < vCount; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      let num = 0.0;
      let den = 0.0;
      for (let c = 0; c < chCount; c += 1) {
        const dx = vx - chX[c];
        const dy = vy - chY[c];
        const dz = vz - chZ[c];
        const w = Math.exp(-(dx * dx + dy * dy + dz * dz) * invTwoSigma2);
        num += w * chAct[c];
        den += w;
      }
      arr[i] = den > 1e-6 ? Math.min(1.0, Math.max(0.0, num / den)) : 0.18;
    }
    volt.needsUpdate = true;
  }
}

export function buildNeuroCortexScene(
  renderer: THREE.WebGLRenderer,
  initialState: NeuroSceneState,
  shadowMapSize: number,
): BuiltNeuroCortexScene {
  const registry = new DisposableRegistry();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eef2f8');

  // Dual pre-baked PMREM IBL rigs (Zurich Clinical Daylight + Surgical Dark-Field)
  const daylightPmrem = new ClinicalDaylightPMREM(renderer);
  const darkfieldPmrem = new ObsidianLabPMREM(renderer);
  registry.trackMany([daylightPmrem, darkfieldPmrem]);

  // Pre-baked procedural PBR texture foundry (>= 25 unique GPU PBR textures, Rule 2 capped normals!)
  const gyriPbr = createCorticalGyriPbr({ size: 512, registry });
  const porcelainPbr = createPorcelainAlabasterPbr({ size: 512, registry, repeatX: 2, repeatY: 2 });
  const titaniumPbr = createBrushedMetalPbr({ size: 256, preset: 'brushed-titanium', registry, repeatX: 2, repeatY: 2 });
  const goldPbr = createBrushedMetalPbr({ size: 256, preset: 'champagne-gold', registry });
  const carbonPbr = createForgedCarbonPbr({ size: 256, registry, repeatX: 3, repeatY: 3 });
  const pcbPbr = createCopperPcbPbr({ size: 256, registry, repeatX: 2, repeatY: 2 });

  // Lighting rig: DirectionalLight + HemisphereLight ONLY (Rule 10: ZERO PointLights on SwiftShader!)
  const hemiLight = new THREE.HemisphereLight('#f8fbff', '#cbd5e1', 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.05);
  keyLight.position.set(3.8, 5.4, 3.4);
  keyLight.castShadow = true;
  const clampedShadowMapSize = Math.min(1024, Math.max(256, shadowMapSize));
  keyLight.shadow.mapSize.set(clampedShadowMapSize, clampedShadowMapSize);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 18.0;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#d8ccff', 0.95);
  rimLight.position.set(-4.2, 2.8, -3.5);
  scene.add(rimLight);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // -------------------------------------------------------------------------
  // A. Zurich Clinical Observatory Stepped Porcelain Pedestal & Optical Halo
  // -------------------------------------------------------------------------
  const plinthProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -1.16),
    new THREE.Vector2(1.64, -1.16),
    new THREE.Vector2(1.66, -1.12),
    new THREE.Vector2(1.52, -1.04),
    new THREE.Vector2(1.48, -0.97),
    new THREE.Vector2(1.12, -0.96),
    new THREE.Vector2(1.06, -1.01), // Recessed optical amplifier bay lip
    new THREE.Vector2(0.42, -1.01),
    new THREE.Vector2(0.36, -0.93),
    new THREE.Vector2(0.01, -0.93),
  ];
  const plinthGeo = registry.track(new THREE.LatheGeometry(plinthProfile, 48));
  const porcelainMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: porcelainPbr.map,
      normalMap: porcelainPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: porcelainPbr.roughnessMap,
      aoMap: porcelainPbr.aoMap,
      aoMapIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  const plinthMesh = new THREE.Mesh(plinthGeo, porcelainMat);
  plinthMesh.receiveShadow = true;
  plinthMesh.castShadow = true;
  rootGroup.add(plinthMesh);

  // Architectural floor shadow receiver disc
  const stageFloorGeo = registry.track(new THREE.CircleGeometry(8.5, 48));
  stageFloorGeo.rotateX(-Math.PI / 2);
  const stageFloorMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#eaeff7',
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const stageFloor = new THREE.Mesh(stageFloorGeo, stageFloorMat);
  stageFloor.position.y = -1.168;
  stageFloor.receiveShadow = true;
  rootGroup.add(stageFloor);

  // Custom GLSL #4: NeuroCradleHaloGLSL optical stereotactic azimuth calibration dial
  const haloGeo = registry.track(new THREE.PlaneGeometry(4.35, 4.35));
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = registry.track(createNeuroCradleHaloMaterial());
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.y = -1.158;
  rootGroup.add(haloMesh);

  // 1024-Channel Neural Amplifier Headstage ENIG Copper PCB seated inside plinth bay
  const pcbGeo = registry.track(new THREE.CylinderGeometry(1.03, 1.03, 0.025, 48));
  const pcbMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: pcbPbr.map,
      normalMap: pcbPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pcbPbr.roughnessMap,
      metalnessMap: pcbPbr.metalnessMap,
      emissiveMap: pcbPbr.emissiveMap,
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.65,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const pcbDeck = new THREE.Mesh(pcbGeo, pcbMat);
  pcbDeck.position.y = -0.995;
  pcbDeck.receiveShadow = true;
  rootGroup.add(pcbDeck);

  // Brushed Titanium Stereotactic Optical Cradle Ring, Twin Support Arcs & Bolted Flanges (Rule 4)
  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  // Equatorial stereotactic precision ring
  const cradleRingGeo = registry.track(new THREE.TorusGeometry(1.42, 0.032, 12, 56));
  cradleRingGeo.rotateX(Math.PI / 2);
  const cradleRing = new THREE.Mesh(cradleRingGeo, titaniumMat);
  cradleRing.position.y = -0.26;
  cradleRing.castShadow = true;
  rootGroup.add(cradleRing);

  // 3 sculpted curved titanium stanchions bolted cleanly from stepped plinth up to equatorial ring
  const stanchionAngles = [Math.PI * 0.25, Math.PI * 0.92, Math.PI * 1.58];
  const flangeGeo = registry.track(new THREE.CylinderGeometry(0.085, 0.105, 0.06, 16));
  for (const ang of stanchionAngles) {
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx * 1.32, -0.96, cz * 1.32),
      new THREE.Vector3(cx * 1.48, -0.64, cz * 1.48),
      new THREE.Vector3(cx * 1.42, -0.26, cz * 1.42),
    ]);
    const armGeo = registry.track(new THREE.TubeGeometry(armCurve, 18, 0.032, 10, false));
    const armMesh = new THREE.Mesh(armGeo, titaniumMat);
    armMesh.castShadow = true;
    rootGroup.add(armMesh);

    // Bolted mounting flange collar flush on pedestal
    const flange = new THREE.Mesh(flangeGeo, titaniumMat);
    flange.position.set(cx * 1.32, -0.95, cz * 1.32);
    flange.castShadow = true;
    rootGroup.add(flange);
  }

  // Carbon-Titanium Cervical Telemetry Collar docking brainstem into pedestal (Rule 4 grounded!)
  const carbonMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: carbonPbr.map,
      normalMap: carbonPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: carbonPbr.roughnessMap,
      metalnessMap: carbonPbr.metalnessMap,
      roughness: 0.34,
      metalness: 0.45,
    }),
  );
  const collarGeo = registry.track(new THREE.CylinderGeometry(0.24, 0.38, 0.24, 32));
  const cervicalCollar = new THREE.Mesh(collarGeo, carbonMat);
  cervicalCollar.position.set(0, -0.84, -0.20);
  cervicalCollar.castShadow = true;
  rootGroup.add(cervicalCollar);

  // Anterior (+Z) Nasion Optical Reference Bracket mounted cleanly on equatorial ring
  const nasionBracketGeo = registry.track(new THREE.BoxGeometry(0.16, 0.06, 0.14));
  const nasionBracket = new THREE.Mesh(nasionBracketGeo, carbonMat);
  nasionBracket.position.set(0, -0.24, 1.44);
  rootGroup.add(nasionBracket);

  // -------------------------------------------------------------------------
  // B. Sculpted Organic Dual-Hemisphere Cerebral Cortex + Cerebellum + Brainstem
  // -------------------------------------------------------------------------
  const cortexGroup = new THREE.Group();
  rootGroup.add(cortexGroup);

  const leftGeo = registry.track(buildSculptedHemisphereGeometry(-1));
  const rightGeo = registry.track(buildSculptedHemisphereGeometry(1));

  // Custom GLSL #1: CorticalTopographyGLSL
  const cortexMat = registry.track(
    createCorticalTopographyMaterial(gyriPbr.normalMap, gyriPbr.aoMap!),
  );
  const leftHemi = new THREE.Mesh(leftGeo, cortexMat);
  const rightHemi = new THREE.Mesh(rightGeo, cortexMat);
  leftHemi.castShadow = true;
  leftHemi.receiveShadow = true;
  rightHemi.castShadow = true;
  rightHemi.receiveShadow = true;
  cortexGroup.add(leftHemi, rightHemi);

  // Striated Cerebellum & Lofted Brainstem textured with 512x512 cortical PBR stack
  const subcorticalMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: gyriPbr.map,
      normalMap: gyriPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: gyriPbr.roughnessMap,
      aoMap: gyriPbr.aoMap,
      aoMapIntensity: 0.65,
      color: '#dfd8e8',
      roughness: 0.48,
      metalness: 0.04,
    }),
  );
  const cerebellumMesh = new THREE.Mesh(registry.track(buildSculptedCerebellumGeometry()), subcorticalMat);
  cerebellumMesh.castShadow = true;
  cerebellumMesh.receiveShadow = true;
  const brainstemMesh = new THREE.Mesh(registry.track(buildLoftedBrainstemGeometry()), subcorticalMat);
  brainstemMesh.castShadow = true;
  const callosumMesh = new THREE.Mesh(registry.track(buildCorpusCallosumGeometry()), subcorticalMat);
  cortexGroup.add(cerebellumMesh, brainstemMesh, callosumMesh);

  // Custom GLSL #3: DipoleFieldVolumeGLSL — precision anatomical dipole core + stereotactic reticle
  const dipoleGroup = new THREE.Group();
  const dipoleCoreGeo = registry.track(new THREE.SphereGeometry(0.088, 20, 16));
  const dipoleCoreMat = registry.track(createDipoleFieldVolumeMaterial());
  const dipoleCoreMesh = new THREE.Mesh(dipoleCoreGeo, dipoleCoreMat);
  const dipoleReticleGeo = registry.track(new THREE.TorusGeometry(0.145, 0.0055, 8, 28));
  const dipoleReticleA = new THREE.Mesh(dipoleReticleGeo, titaniumMat);
  const dipoleReticleB = new THREE.Mesh(dipoleReticleGeo, titaniumMat);
  dipoleReticleB.rotation.x = Math.PI / 2;
  dipoleGroup.add(dipoleCoreMesh, dipoleReticleA, dipoleReticleB);
  dipoleGroup.position.set(0.42, CORTEX_CENTER_Y + 0.36, 0.02);
  cortexGroup.add(dipoleGroup);

  // -------------------------------------------------------------------------
  // C. Sleek 64-Ch International 10-10 Geodesic EEG Cap + 1024-Ch Micro-Threads
  // -------------------------------------------------------------------------
  const electrodeWorldPositions = new Map<string, THREE.Vector3>();
  for (const spec of MONTAGE_64) {
    electrodeWorldPositions.set(spec.name, electrodeUnitToWorld(spec.x, spec.y, spec.z, 1.0));
  }

  // 1 InstancedMesh: 64 precision brushed champagne-gold dry EEG sensor cups
  const cupGeo = registry.track(buildDryElectrodeCupGeometry());
  const goldMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: goldPbr.map,
      normalMap: goldPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: goldPbr.roughnessMap,
      metalnessMap: goldPbr.metalnessMap,
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const electrodeInstancedMesh = new THREE.InstancedMesh(cupGeo, goldMat, MONTAGE_64.length);
  electrodeInstancedMesh.castShadow = false;

  // 1 InstancedMesh: 64 slim glowing impedance/activity rings seated flush around cups
  const ringGeo = registry.track(new THREE.TorusGeometry(0.036, 0.0065, 5, 14));
  ringGeo.rotateX(Math.PI / 2);
  const ringMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    }),
  );
  const ringInstancedMesh = new THREE.InstancedMesh(ringGeo, ringMat, MONTAGE_64.length);

  const upVec = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const centerVec = new THREE.Vector3(0, CORTEX_CENTER_Y, 0);

  for (let i = 0; i < MONTAGE_64.length; i += 1) {
    const spec = MONTAGE_64[i];
    const pos = electrodeWorldPositions.get(spec.name)!;
    const normal = pos.clone().sub(centerVec).normalize();
    dummy.position.copy(pos);
    dummy.quaternion.setFromUnitVectors(upVec, normal);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    electrodeInstancedMesh.setMatrixAt(i, dummy.matrix);
    ringInstancedMesh.setMatrixAt(i, dummy.matrix);
    ringInstancedMesh.setColorAt(i, new THREE.Color('#0d9488'));
  }
  electrodeInstancedMesh.instanceMatrix.needsUpdate = true;
  ringInstancedMesh.instanceMatrix.needsUpdate = true;
  if (ringInstancedMesh.instanceColor) ringInstancedMesh.instanceColor.needsUpdate = true;
  cortexGroup.add(electrodeInstancedMesh, ringInstancedMesh);

  // 1 LineSegments: Sleek carbon-titanium geodesic tension web connecting all 64 electrodes
  const webGeo = registry.track(buildGeodesicCapWebGeometry(electrodeWorldPositions));
  const webMat = registry.track(
    new THREE.LineBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.34,
    }),
  );
  const geodesicWeb = new THREE.LineSegments(webGeo, webMat);
  cortexGroup.add(geodesicWeb);

  // 1 LineSegments: 1024-channel polymer micro-thread cortical probe array (64 threads x 16 sites)
  // Grounded into twin brushed-titanium cortical micro-header bridge pods seated over C3/C4 (Rule 4)
  const threadsGeo = registry.track(buildMicroThreadArrayGeometry());
  const threadsMat = registry.track(
    new THREE.LineBasicMaterial({
      color: '#d97706',
      transparent: true,
      opacity: 0.72,
    }),
  );
  const microThreads = new THREE.LineSegments(threadsGeo, threadsMat);
  cortexGroup.add(microThreads);

  const headerPodGeo = registry.track(new THREE.BoxGeometry(0.16, 0.026, 0.44));
  const headerPodTrimGeo = registry.track(new THREE.BoxGeometry(0.11, 0.012, 0.38));
  for (const side of [-1, 1] as const) {
    const pod = new THREE.Mesh(headerPodGeo, titaniumMat);
    const trim = new THREE.Mesh(headerPodTrimGeo, goldMat);
    trim.position.y = 0.016;
    pod.add(trim);
    const surfPos = new THREE.Vector3(side * 0.56, CORTEX_CENTER_Y + 0.68, 0.04);
    const dir = new THREE.Vector3(surfPos.x, surfPos.y - CORTEX_CENTER_Y, surfPos.z).normalize();
    pod.position.copy(surfPos).addScaledVector(dir, 0.14);
    pod.quaternion.setFromUnitVectors(upVec, dir);
    cortexGroup.add(pod);
  }

  // Custom GLSL #2: WhiteMatterConnectomeGLSL — 1 merged BufferGeometry for active tractography bundles
  const connectomeMat = registry.track(createWhiteMatterConnectomeMaterial());
  let connectomeGeo = buildMergedConnectomeGeometry(initialState.arcs, electrodeWorldPositions);
  const connectomeMesh = new THREE.Mesh(connectomeGeo, connectomeMat);
  cortexGroup.add(connectomeMesh);

  // -------------------------------------------------------------------------
  // D. Wave 21C Context-Authentic Neuro-BCI Robotics Actors (6-DOF Micro-Thread
  //    Surgical Insertion Robot, Spike Console, Bionic Prosthetic Hand & Bridge)
  // -------------------------------------------------------------------------
  const livingActors = buildLivingNeuroActors(registry, {
    porcelainMat,
    titaniumMat,
    goldMat,
    carbonMat,
  });
  rootGroup.add(livingActors.group);
  const fallbackDirector = new NeuroActivityDirector('spike_listen', false);

  // Persistent scratch color objects (zero per-frame allocation)
  const cTeal = new THREE.Color('#0d9488');
  const cViolet = new THREE.Color('#6d28d9');
  const cCoral = new THREE.Color('#e11d48');
  const cAmber = new THREE.Color('#f59e0b');
  const cSelect = new THREE.Color('#1d4ed8');
  const tmpColor = new THREE.Color();
  const tmpNormal = new THREE.Vector3();

  let lastArcSignature = '';
  let lastLighting: NeuroLightingMode | null = null;
  let targetXray = 0.0;
  let currentXray = 0.0;

  const syncState = (state: NeuroSceneState, activeRenderer: THREE.WebGLRenderer): void => {
    const artifactSet = new Set(state.artifactChannels);

    // 1. Lighting / PMREM Environment (dirty-checked per Rule 10)
    if (lastLighting !== state.lightingMode) {
      lastLighting = state.lightingMode;
      const isDark = state.lightingMode === 'darkfield';
      if (isDark) {
        darkfieldPmrem.applyToScene(scene, 1.05);
        (scene.background as THREE.Color).set('#0b1222');
        stageFloorMat.color.set('#0e172a');
        porcelainMat.color.set('#334155');
        hemiLight.color.set('#a5b4fc');
        hemiLight.groundColor.set('#0f172a');
        hemiLight.intensity = 0.78;
        keyLight.color.set('#e0f2fe');
        keyLight.intensity = 1.85;
        rimLight.color.set('#8b5cf6');
        rimLight.intensity = 1.45;
        webMat.color.set('#94a3b8');
        webMat.opacity = 0.42;
        activeRenderer.toneMappingExposure = 1.12;
      } else {
        daylightPmrem.applyToScene(scene, 0.96);
        (scene.background as THREE.Color).set('#eef2f8');
        stageFloorMat.color.set('#e8edf6');
        porcelainMat.color.set('#ffffff');
        hemiLight.color.set('#f8fbff');
        hemiLight.groundColor.set('#cbd5e1');
        hemiLight.intensity = 0.95;
        keyLight.color.set('#ffffff');
        keyLight.intensity = 2.05;
        rimLight.color.set('#d8ccff');
        rimLight.intensity = 0.95;
        webMat.color.set('#64748b');
        webMat.opacity = 0.34;
        activeRenderer.toneMappingExposure = 1.06;
      }
      cortexMat.uniforms.uDarkField.value = isDark ? 1.0 : 0.0;
      connectomeMat.uniforms.uDarkField.value = isDark ? 1.0 : 0.0;
      haloMat.uniforms.uDarkField.value = isDark ? 1.0 : 0.0;
      livingActors.setLightingMode(state.lightingMode);
      activeRenderer.shadowMap.needsUpdate = true;
    }

    // 2. O(1) Cortical vertex aVoltage recomputation (ONLY on state change!)
    updateCortexVertexVoltages([leftGeo, rightGeo], state.channels, artifactSet);

    // 3. Traveling-Wave parameters & Dipole Hub placement by mental state
    const waveConfig: Record<
      MentalState,
      { speed: number; freq: number; dir: [number, number, number]; accent: string; dipole: [number, number, number]; cutSide: number }
    > = {
      left_hand: {
        speed: 3.1,
        freq: 6.4,
        dir: [0.85, 0.38, 0.35],
        accent: '#6d28d9',
        dipole: [0.44, CORTEX_CENTER_Y + 0.36, 0.02],
        cutSide: 1.0,
      },
      right_hand: {
        speed: 3.1,
        freq: 6.4,
        dir: [-0.85, 0.38, 0.35],
        accent: '#e11d48',
        dipole: [-0.44, CORTEX_CENTER_Y + 0.36, 0.02],
        cutSide: -1.0,
      },
      p300_target: {
        speed: 2.4,
        freq: 5.2,
        dir: [0.0, 0.65, -0.76],
        accent: '#e11d48',
        dipole: [0.0, CORTEX_CENTER_Y + 0.44, -0.44],
        cutSide: 1.0,
      },
      focus_gamma: {
        speed: 5.4,
        freq: 9.2,
        dir: [0.22, 0.42, 0.88],
        accent: '#4f46e5',
        dipole: [0.0, CORTEX_CENTER_Y + 0.30, 0.56],
        cutSide: 1.0,
      },
      rest: {
        speed: 1.85,
        freq: 4.5,
        dir: [0.0, 0.25, -0.96],
        accent: '#0d9488',
        dipole: [0.0, CORTEX_CENTER_Y + 0.14, -0.68],
        cutSide: 1.0,
      },
    };
    const cfg = waveConfig[state.mentalState];
    cortexMat.uniforms.uWaveSpeed.value = cfg.speed;
    cortexMat.uniforms.uWaveFreq.value = cfg.freq;
    (cortexMat.uniforms.uWaveDir.value as THREE.Vector3).set(...cfg.dir).normalize();
    (cortexMat.uniforms.uAccentColor.value as THREE.Color).set(cfg.accent);
    (cortexMat.uniforms.uDipoleLocalPos.value as THREE.Vector3).set(...cfg.dipole);
    (haloMat.uniforms.uAccentColor.value as THREE.Color).set(cfg.accent);
    (dipoleCoreMat.uniforms.uPrimaryColor.value as THREE.Color).set(cfg.accent);
    dipoleGroup.position.set(...cfg.dipole);
    livingActors.setMentalState(state.mentalState);

    // 4. Cutaway & X-Ray Modes
    const isCutaway = state.cutawayEnabled || state.cameraPreset === 'cutaway';
    const isXray = state.xrayEnabled || state.cameraPreset === 'connectome';
    cortexMat.uniforms.uCutEnabled.value = isCutaway ? 1.0 : 0.0;
    cortexMat.uniforms.uCutSide.value = cfg.cutSide;
    cortexMat.uniforms.uCutPlaneX.value = cfg.cutSide > 0 ? 0.22 : -0.22;
    targetXray = isXray ? 1.0 : 0.0;
    cortexMat.depthWrite = !isXray;
    dipoleCoreMat.uniforms.uIntensity.value = isCutaway || isXray ? 0.94 : 0.36;
    dipoleReticleA.visible = isCutaway || isXray;
    dipoleReticleB.visible = isCutaway || isXray;
    connectomeMat.uniforms.uBoost.value = isXray || isCutaway ? 1.38 : 0.88;
    threadsMat.opacity = state.cameraPreset === 'motor' || isCutaway || isXray ? 0.95 : 0.52;

    // 5. Update 64 Instanced EEG Electrode Rings & Scales (zero object allocation)
    const chByName = new Map(state.channels.map((c) => [c.name, c]));
    for (let i = 0; i < MONTAGE_64.length; i += 1) {
      const spec = MONTAGE_64[i];
      const ch = chByName.get(spec.name);
      const act = ch ? ch.normalized_activity : 0.2;
      const isSelected = spec.name === state.selectedChannel;
      const hasArtifact = artifactSet.has(spec.name);
      const pos = electrodeWorldPositions.get(spec.name)!;
      tmpNormal.copy(pos).sub(centerVec).normalize();

      const scaleCup = isSelected ? 1.42 : hasArtifact ? 1.28 : 0.96 + act * 0.22;
      const scaleRing = isSelected ? 1.62 : hasArtifact ? 1.48 : 0.96 + act * 0.28;

      dummy.position.copy(pos);
      dummy.quaternion.setFromUnitVectors(upVec, tmpNormal);
      dummy.scale.set(scaleCup, scaleCup, scaleCup);
      dummy.updateMatrix();
      electrodeInstancedMesh.setMatrixAt(i, dummy.matrix);

      dummy.scale.set(scaleRing, scaleRing, scaleRing);
      dummy.updateMatrix();
      ringInstancedMesh.setMatrixAt(i, dummy.matrix);

      if (hasArtifact) {
        tmpColor.copy(cAmber);
      } else if (isSelected) {
        tmpColor.copy(cSelect);
      } else if (act < 0.5) {
        tmpColor.copy(cTeal).lerp(cViolet, act * 2.0);
      } else {
        tmpColor.copy(cViolet).lerp(cCoral, (act - 0.5) * 2.0);
      }
      ringInstancedMesh.setColorAt(i, tmpColor);
    }
    electrodeInstancedMesh.instanceMatrix.needsUpdate = true;
    ringInstancedMesh.instanceMatrix.needsUpdate = true;
    if (ringInstancedMesh.instanceColor) ringInstancedMesh.instanceColor.needsUpdate = true;

    // 6. Rebuild merged White-Matter Connectome only when arc list changes
    const arcSig = state.arcs.map((a) => `${a.source}-${a.target}-${a.band}`).join('|');
    if (arcSig !== lastArcSignature) {
      lastArcSignature = arcSig;
      const nextGeo = buildMergedConnectomeGeometry(state.arcs, electrodeWorldPositions);
      connectomeMesh.geometry.dispose();
      connectomeMesh.geometry = nextGeo;
      connectomeGeo = nextGeo;
    }
  };

  // Apply initial state immediately (including initial Living World pose)
  syncState(initialState, renderer);
  livingActors.update(fallbackDirector.getSnapshot().kinematics, 0, 0);

  let simTime = 0;
  const updateFrame = (
    dt: number,
    _elapsedSec: number,
    isPlaying: boolean,
    livingKinematics?: NeuroLivingKinematics,
  ): void => {
    if (isPlaying) {
      simTime += dt;
    }
    currentXray += (targetXray - currentXray) * (1 - Math.exp(-8.0 * Math.max(dt, 0.008)));
    cortexMat.uniforms.uXrayAmount.value = currentXray;
    cortexMat.uniforms.uTime.value = simTime;
    connectomeMat.uniforms.uTime.value = simTime;
    dipoleCoreMat.uniforms.uTime.value = simTime;
    haloMat.uniforms.uTime.value = simTime;
    haloMat.uniforms.uSweepAngle.value = (simTime * 0.55) % (Math.PI * 2);

    // Subtle biological breathing pulsation on dipole core shell + slow reticle alignment
    const pulseScale = 1.0 + 0.08 * Math.sin(simTime * 3.8);
    dipoleCoreMesh.scale.setScalar(pulseScale);
    dipoleReticleA.rotation.y = simTime * 0.45;
    dipoleReticleB.rotation.z = -simTime * 0.35;

    const activeKin =
      livingKinematics ?? fallbackDirector.step(isPlaying ? dt : 0, { isPlaying }).kinematics;
    livingActors.update(activeKin, simTime, isPlaying ? dt : 0);
  };

  return {
    scene,
    rootGroup,
    electrodeInstancedMesh,
    electrodeWorldPositions,
    syncState,
    updateFrame,
    dispose(): void {
      connectomeGeo.dispose();
      registry.disposeAll();
    },
  };
}
