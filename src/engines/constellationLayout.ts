import type { FlagshipWorkItem } from '../data/atelierContent';
import {
  getWorkStackGroup,
  getWorkWaveLabel,
  isMonorepoSystem,
  WAVE10_WORK_IDS,
  type StackGroupId,
} from './galleryFilter';

export type ConstellationFocusId = 'all' | 'dotnet' | 'fastapi' | 'hub' | 'wave10';

export interface ConstellationNode {
  id: string;
  index: string;
  title: string;
  version: string;
  stackGroup: StackGroupId;
  waveLabel: string;
  ciBadge: string;
  highlightMetric: string;
  liveUrl: string;
  repoUrl: string;
  isWave10: boolean;
  isRootHub: boolean;
  isMonorepo: boolean;
  colorHex: string;
  position: [number, number, number];
  /** Normalized 2D projection [0..100, 0..100] for crisp SVG fallback */
  svgPoint: [number, number];
  radius: number;
}

export interface ConstellationEdge {
  fromId: string;
  toId: string;
  colorHex: string;
  opacity: number;
}

export interface ConstellationGraph {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
  stats: {
    total: number;
    dotnet: number;
    fastapi: number;
    hubs: number;
    wave10: number;
  };
}

export const STACK_CLUSTER_COLORS: Record<StackGroupId, string> = {
  dotnet: '#38BDF8',  // Cobalt Azure (.NET 10)
  fastapi: '#34D399', // Emerald Mint (Python 3.12 FastAPI)
  hub: '#F59E0B',     // Warm Amber (Core Ecosystem Hubs)
};

export interface CameraFocusPreset {
  id: ConstellationFocusId;
  labelEn: string;
  labelVi: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_FOCUS_PRESETS: CameraFocusPreset[] = [
  {
    id: 'all',
    labelEn: 'Galaxy (67)',
    labelVi: 'Toàn Cảnh (67)',
    position: [0, 3.2, 13.8],
    target: [0, 0, 0],
  },
  {
    id: 'dotnet',
    labelEn: '.NET 10 (37)',
    labelVi: '.NET 10 (37)',
    position: [-5.8, 2.2, 7.6],
    target: [-4.1, 0, 0],
  },
  {
    id: 'fastapi',
    labelEn: 'FastAPI (27)',
    labelVi: 'FastAPI (27)',
    position: [5.8, 2.2, 7.6],
    target: [4.1, 0, 0],
  },
  {
    id: 'hub',
    labelEn: 'Core Hubs (3)',
    labelVi: 'Core Hubs (3)',
    position: [0, 2.4, 5.4],
    target: [0, 0.25, 0],
  },
  {
    id: 'wave10',
    labelEn: 'Wave 10 (4)',
    labelVi: 'Wave 10 (4)',
    position: [0, 4.6, 8.8],
    target: [0, 1.35, 0],
  },
];

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function projectToSvg(x: number, y: number, z: number): [number, number] {
  // Deterministic isometric-like projection onto [8..92, 12..88]
  const px = 50 + (x * 0.92 + z * 0.22) * 5.6;
  const py = 50 - (y * 0.95 - z * 0.18) * 9.8;
  return [
    Number(Math.min(94, Math.max(6, px)).toFixed(2)),
    Number(Math.min(90, Math.max(10, py)).toFixed(2)),
  ];
}

/**
 * Builds deterministic 3D galaxy coordinates for all 67 Live Production Web Apps:
 * 3 Core Hubs (Amber nucleus) + 37 .NET 10 Systems (Cobalt wing) + 27 FastAPI Systems (Emerald wing).
 */
export function buildEcosystemConstellation(works: FlagshipWorkItem[]): ConstellationGraph {
  const nodes: ConstellationNode[] = [];
  const edges: ConstellationEdge[] = [];

  // 1. Root Hyperion Atelier OS Hub at galactic nucleus apex
  const hyperionPos: [number, number, number] = [0, 0.72, 0];
  nodes.push({
    id: 'hyperion-atelier',
    index: '00',
    title: 'Hyperion Atelier OS',
    version: 'v19.0 · Portfolio OS',
    stackGroup: 'hub',
    waveLabel: 'Core Ecosystem Hub',
    ciBadge: 'Live OS Root',
    highlightMetric: '67 Live Apps · Wave 11 WebGL2 Monoliths · Live Inspector',
    liveUrl: 'https://tvt987.github.io/',
    repoUrl: 'https://github.com/tvt987/hyperion-atelier',
    isWave10: false,
    isRootHub: true,
    isMonorepo: false,
    colorHex: STACK_CLUSTER_COLORS.hub,
    position: hyperionPos,
    svgPoint: projectToSvg(...hyperionPos),
    radius: 0.28,
  });

  const hubs: FlagshipWorkItem[] = [];
  const dotnetWorks: FlagshipWorkItem[] = [];
  const fastapiWorks: FlagshipWorkItem[] = [];

  for (const w of works) {
    const group = getWorkStackGroup(w);
    if (group === 'hub') hubs.push(w);
    else if (group === 'dotnet') dotnetWorks.push(w);
    else fastapiWorks.push(w);
  }

  // 2. Remaining Core Hubs (TVT Studio v16.0 & TVT Pro Tools v7.0) orbiting nucleus
  hubs.forEach((w, idx) => {
    const angle = idx === 0 ? -Math.PI * 0.25 : Math.PI * 0.75;
    const pos: [number, number, number] = [
      Number((Math.cos(angle) * 1.15).toFixed(3)),
      Number((-0.25 + idx * 0.16).toFixed(3)),
      Number((Math.sin(angle) * 1.15).toFixed(3)),
    ];
    nodes.push({
      id: w.id,
      index: w.index,
      title: w.title,
      version: w.version,
      stackGroup: 'hub',
      waveLabel: getWorkWaveLabel(w.id),
      ciBadge: w.ciBadge,
      highlightMetric: w.highlightMetric,
      liveUrl: w.liveUrl,
      repoUrl: w.repoUrl,
      isWave10: false,
      isRootHub: false,
      isMonorepo: false,
      colorHex: STACK_CLUSTER_COLORS.hub,
      position: pos,
      svgPoint: projectToSvg(...pos),
      radius: 0.23,
    });
    edges.push({
      fromId: 'hyperion-atelier',
      toId: w.id,
      colorHex: STACK_CLUSTER_COLORS.hub,
      opacity: 0.65,
    });
  });

  if (hubs.length >= 2) {
    edges.push({
      fromId: hubs[0].id,
      toId: hubs[1].id,
      colorHex: STACK_CLUSTER_COLORS.hub,
      opacity: 0.45,
    });
  }

  // 3. Helper to place Fibonacci spiral-shell cluster wing
  const placeClusterWing = (
    list: FlagshipWorkItem[],
    stackGroup: 'dotnet' | 'fastapi',
    centerX: number,
    centerZ: number
  ) => {
    const colorHex = STACK_CLUSTER_COLORS[stackGroup];
    let prevId: string | null = null;
    const n = Math.max(1, list.length);

    list.forEach((w, i) => {
      const isWave10 = WAVE10_WORK_IDS.has(w.id);
      const t = (i + 0.5) / n;
      const phi = Math.acos(1 - 2 * t);
      const theta = GOLDEN_ANGLE * (i + 1) + (stackGroup === 'dotnet' ? 0.4 : 2.1);

      // Wave 10 Crown Jewels float in an elevated crown arc near the upper bridge
      let x: number;
      let y: number;
      let z: number;
      if (isWave10) {
        const crownOffset = stackGroup === 'dotnet' ? -1 : 1;
        const idxInPair = list.filter((xItem, idx2) => idx2 <= i && WAVE10_WORK_IDS.has(xItem.id)).length - 1;
        x = centerX * 0.56 + crownOffset * idxInPair * 1.1;
        y = 1.65 + (idxInPair % 2) * 0.48;
        z = (idxInPair === 0 ? 1.15 : -1.05);
      } else {
        const shellRadius = 1.65 + (i % 3) * 0.46;
        x = centerX + shellRadius * Math.sin(phi) * Math.cos(theta);
        y = shellRadius * 0.72 * Math.cos(phi);
        z = centerZ + shellRadius * Math.sin(phi) * Math.sin(theta);
      }

      const pos: [number, number, number] = [
        Number(x.toFixed(3)),
        Number(y.toFixed(3)),
        Number(z.toFixed(3)),
      ];

      nodes.push({
        id: w.id,
        index: w.index,
        title: w.title,
        version: w.version,
        stackGroup,
        waveLabel: getWorkWaveLabel(w.id),
        ciBadge: w.ciBadge,
        highlightMetric: w.highlightMetric,
        liveUrl: w.liveUrl,
        repoUrl: w.repoUrl,
        isWave10,
        isRootHub: false,
        isMonorepo: isMonorepoSystem(w),
        colorHex,
        position: pos,
        svgPoint: projectToSvg(...pos),
        radius: isWave10 ? 0.21 : 0.135,
      });

      // Connect Wave 10 Crown Jewels and every 6th flagship directly to Hyperion nucleus
      if (isWave10 || i % 6 === 0) {
        edges.push({
          fromId: 'hyperion-atelier',
          toId: w.id,
          colorHex,
          opacity: isWave10 ? 0.52 : 0.22,
        });
      }
      // Subtle intra-cluster filament ring
      if (prevId && (i % 2 === 0 || isWave10)) {
        edges.push({
          fromId: prevId,
          toId: w.id,
          colorHex,
          opacity: 0.16,
        });
      }
      prevId = w.id;
    });
  };

  placeClusterWing(dotnetWorks, 'dotnet', -4.25, 0.25);
  placeClusterWing(fastapiWorks, 'fastapi', 4.25, -0.25);

  return {
    nodes,
    edges,
    stats: {
      total: nodes.length,
      dotnet: dotnetWorks.length,
      fastapi: fastapiWorks.length,
      hubs: 1 + hubs.length,
      wave10: nodes.filter((n) => n.isWave10).length,
    },
  };
}
