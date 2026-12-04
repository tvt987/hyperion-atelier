import type { FlagshipWorkItem, WorkCategory } from '../data/atelierContent';

export type GalleryStackWaveFilter =
  | 'all'
  | 'wave10'
  | 'wave8'
  | 'wave7'
  | 'wave6'
  | 'dotnet'
  | 'fastapi'
  | 'webgl3d';

export interface StackWavePillSpec {
  id: GalleryStackWaveFilter;
  labelEn: string;
  labelVi: string;
}

export const WAVE10_WORK_IDS = new Set<string>([
  'nexus-gpu-raycluster',
  'synapse-robotics-ik',
  'aegis-zero-trust-iam',
  'helios-climate-grid',
]);

export const WAVE8_WORK_IDS = new Set<string>([
  'kestrel-hft-matching',
  'vortex-cfd-aero',
  'vaultmesh-fhe-compute',
  'hydra-pg-sharding',
  'lumina-raytrace-pbr',
  'quanta-qec-surface',
  'nomad-bgp-anycast',
  'aegis-wasm-sandbox',
  'pyro-wildfire-twin',
  'meridian-subsea-cable',
  'cortex-neuro-bci',
  'stratos-drone-swarm',
  'titan-bridge-fea',
  'chrono-consensus-bft',
  'echo-sonar-ocean',
  'prism-color-cinema',
  'ledger-sepa-iso',
  'aurora-fusion-tokamak',
  'atlas-rail-etcs',
  'quake-seismic-twin',
  'forge-k8s-scheduler',
]);

export const WAVE7_WORK_IDS = new Set<string>([
  'aegis-pqc-vault',
  'gridpulse-vpp-energy',
  'helios-orbital-leo',
  'veriflow-zk-ledger',
  'stratos-ebpf-mesh',
  'helix-protein-forge',
  'foundry-crdt-collab',
  'aether-voice-duplex',
  'carbon-trace-esg',
  'synth-chip-silicon',
]);

export const WAVE6_WORK_IDS = new Set<string>([
  'chronicle-durable-engine',
  'sentinel-agent-firewall',
  'tensor-roofline-studio',
]);

export const CORE_HUB_WORK_IDS = new Set<string>([
  'tvt-studio',
  'tvt-tools',
  'hyperion-atelier',
]);

export const NON_3D_WORK_IDS = new Set<string>([
  'tvt-studio',
  'tvt-tools',
  'atelier-canvas',
  'nexus-lake',
  'verdict-graph',
  'aegispulse',
  'helios-quant-terminal',
  'orbitalflow-saas',
]);

export type StackGroupId = 'dotnet' | 'fastapi' | 'hub';

export function getWorkStackGroup(work: Pick<FlagshipWorkItem, 'id' | 'version'>): StackGroupId {
  if (CORE_HUB_WORK_IDS.has(work.id)) return 'hub';
  if (work.version.includes('.NET 10')) return 'dotnet';
  if (work.version.includes('FastAPI')) return 'fastapi';
  return 'hub';
}

export function getWorkWaveLabel(workId: string): string {
  if (CORE_HUB_WORK_IDS.has(workId)) return 'Core Ecosystem Hub';
  if (WAVE10_WORK_IDS.has(workId)) return 'Wave 10 Crown Jewel';
  if (WAVE8_WORK_IDS.has(workId)) return 'Wave 8 Frontier v3.0';
  if (WAVE7_WORK_IDS.has(workId)) return 'Wave 7 Frontier v3.0';
  if (WAVE6_WORK_IDS.has(workId)) return 'Wave 6 Runtime v3.0';
  return 'Waves 1-5 Master Interactive';
}

export function isFullStackSystem(workId: string): boolean {
  return !CORE_HUB_WORK_IDS.has(workId);
}

export function isMonorepoSystem(work: Pick<FlagshipWorkItem, 'repoUrl'>): boolean {
  return work.repoUrl.startsWith('https://github.com/tvt987/hyperion-atelier/tree/main/systems/');
}

export function matchesStackWaveFilter(
  work: FlagshipWorkItem,
  filter: GalleryStackWaveFilter
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'wave10':
      return WAVE10_WORK_IDS.has(work.id);
    case 'wave8':
      return WAVE8_WORK_IDS.has(work.id);
    case 'wave7':
      return WAVE7_WORK_IDS.has(work.id);
    case 'wave6':
      return WAVE6_WORK_IDS.has(work.id);
    case 'dotnet':
      return work.version.includes('.NET 10');
    case 'fastapi':
      return work.version.includes('FastAPI');
    case 'webgl3d':
      return !NON_3D_WORK_IDS.has(work.id);
    default:
      return true;
  }
}

export function matchesSearchQuery(work: FlagshipWorkItem, rawQuery: string): boolean {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return true;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const waveTags: string[] = [];
  if (WAVE10_WORK_IDS.has(work.id)) waveTags.push('wave 10', 'wave10', 'crown jewel', 'frontier');
  if (WAVE8_WORK_IDS.has(work.id)) waveTags.push('wave 8', 'wave8', 'frontier');
  if (WAVE7_WORK_IDS.has(work.id)) waveTags.push('wave 7', 'wave7', 'frontier');
  if (WAVE6_WORK_IDS.has(work.id)) waveTags.push('wave 6', 'wave6', 'runtime');
  if (!NON_3D_WORK_IDS.has(work.id)) waveTags.push('3d', 'webgl', 'three.js', 'threejs');
  if (isMonorepoSystem(work)) waveTags.push('monorepo');

  const haystack = [
    work.index,
    work.id,
    work.title,
    work.version,
    work.category,
    work.taglineEn,
    work.taglineVi,
    work.highlightMetric,
    work.ciBadge,
    ...work.keywords,
    ...waveTags,
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}

export interface GalleryFilterOptions {
  category: WorkCategory;
  stackWave: GalleryStackWaveFilter;
  query: string;
}

export function filterFlagshipWorks(
  works: FlagshipWorkItem[],
  options: GalleryFilterOptions
): FlagshipWorkItem[] {
  return works.filter((work) => {
    if (options.category !== 'all' && work.category !== options.category) {
      return false;
    }
    if (!matchesStackWaveFilter(work, options.stackWave)) {
      return false;
    }
    return matchesSearchQuery(work, options.query);
  });
}

export function countStackWaveFilters(
  works: FlagshipWorkItem[]
): Record<GalleryStackWaveFilter, number> {
  const counts: Record<GalleryStackWaveFilter, number> = {
    all: works.length,
    wave10: 0,
    wave8: 0,
    wave7: 0,
    wave6: 0,
    dotnet: 0,
    fastapi: 0,
    webgl3d: 0,
  };

  for (const work of works) {
    if (matchesStackWaveFilter(work, 'wave10')) counts.wave10 += 1;
    if (matchesStackWaveFilter(work, 'wave8')) counts.wave8 += 1;
    if (matchesStackWaveFilter(work, 'wave7')) counts.wave7 += 1;
    if (matchesStackWaveFilter(work, 'wave6')) counts.wave6 += 1;
    if (matchesStackWaveFilter(work, 'dotnet')) counts.dotnet += 1;
    if (matchesStackWaveFilter(work, 'fastapi')) counts.fastapi += 1;
    if (matchesStackWaveFilter(work, 'webgl3d')) counts.webgl3d += 1;
  }

  return counts;
}

export function buildStackWavePills(
  counts: Record<GalleryStackWaveFilter, number>
): StackWavePillSpec[] {
  return [
    { id: 'all', labelEn: `All (${counts.all})`, labelVi: `Tất Cả (${counts.all})` },
    { id: 'wave10', labelEn: `Wave 10 (${counts.wave10})`, labelVi: `Wave 10 (${counts.wave10})` },
    { id: 'wave8', labelEn: `Wave 8 (${counts.wave8})`, labelVi: `Wave 8 (${counts.wave8})` },
    { id: 'wave7', labelEn: 'Wave 7 Frontier v3.0', labelVi: 'Wave 7 Frontier v3.0' },
    { id: 'wave6', labelEn: 'Wave 6 Runtime v3.0', labelVi: 'Wave 6 Runtime v3.0' },
    { id: 'dotnet', labelEn: `.NET 10 (${counts.dotnet})`, labelVi: `.NET 10 (${counts.dotnet})` },
    { id: 'fastapi', labelEn: `FastAPI (${counts.fastapi})`, labelVi: `FastAPI (${counts.fastapi})` },
    { id: 'webgl3d', labelEn: `3D WebGL (${counts.webgl3d})`, labelVi: `3D WebGL (${counts.webgl3d})` },
  ];
}
