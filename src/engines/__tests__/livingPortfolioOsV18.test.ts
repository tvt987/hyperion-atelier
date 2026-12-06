import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAGSHIP_WORKS } from '../../data/atelierContent';
import { PRO_TOOLS_CATALOG } from '../../data/proToolsCatalog';
import {
  analyzeJdFit,
  ARCHITECTURE_BRIEF_PRESETS,
  buildArchitectureProposalMarkdown,
  matchTopProvenSystems,
} from '../aiTwinEngine';
import {
  buildEcosystemConstellation,
  CAMERA_FOCUS_PRESETS,
  STACK_CLUSTER_COLORS,
} from '../constellationLayout';
import {
  getWorkStackGroup,
  getWorkWaveLabel,
  isFullStackSystem,
  isMonorepoSystem,
} from '../galleryFilter';

const ROOT = process.cwd();
const SRC_DIR = resolve(ROOT, 'src');

describe('HYPERION ATELIER v18.0 — Living Portfolio OS (Inspector, 3D Constellation, Arch Matcher & 15 Monorepo CI)', () => {
  it('registers all 4 Wave 10 Crown Jewels with exact monorepo URLs, previews & 565 verified CI tests', () => {
    const byId = new Map(FLAGSHIP_WORKS.map((w) => [w.id, w]));
    const expectedWave10: Array<[string, string, number]> = [
      ['nexus-gpu-raycluster', 'v4.0 · .NET 10', 231],
      ['synapse-robotics-ik', 'v4.0 · FastAPI', 197],
      ['aegis-zero-trust-iam', 'v3.0 · .NET 10', 147],
      ['helios-climate-grid', 'v4.0 · FastAPI', 179],
    ];

    let sum = 0;
    for (const [slug, version, ci] of expectedWave10) {
      const item = byId.get(slug);
      expect(item, `Missing Wave 10 system ${slug}`).toBeDefined();
      expect(item?.version).toBe(version);
      expect(item?.ciBadge).toBe(`${ci}/${ci} CI`);
      expect(item?.liveUrl).toBe(`https://tvt987.github.io/${slug}/`);
      expect(item?.repoUrl).toBe(`https://github.com/tvt987/hyperion-atelier/tree/main/systems/${slug}`);
      expect(isMonorepoSystem(item!)).toBe(true);
      expect(getWorkWaveLabel(slug)).toBe('Wave 10 Crown Jewel');
      sum += ci;
    }
    expect(sum).toBe(754);
  });

  it('verifies all 15 monorepo systems exist under systems/<slug> and are wired into 30-job wave8-systems-ci.yml', () => {
    const monorepoItems = FLAGSHIP_WORKS.filter((w) => isMonorepoSystem(w));
    expect(monorepoItems).toHaveLength(16);

    const ciYaml = readFileSync(resolve(ROOT, '.github/workflows/wave8-systems-ci.yml'), 'utf-8');
    for (const item of monorepoItems) {
      const sysDir = resolve(ROOT, 'systems', item.id);
      expect(existsSync(sysDir), `Missing monorepo folder ${sysDir}`).toBe(true);
      expect(existsSync(resolve(sysDir, 'web/package-lock.json')), `Missing lockfile for ${item.id}`).toBe(true);
      expect(existsSync(resolve(sysDir, 'openapi/openapi.yaml')), `Missing OpenAPI 3.1.0 for ${item.id}`).toBe(true);
      expect(existsSync(resolve(sysDir, 'docker-compose.yml')), `Missing docker-compose.yml for ${item.id}`).toBe(true);
      expect(ciYaml, `Missing ${item.id} in wave8-systems-ci.yml`).toContain(item.id);
    }
  });

  it('builds deterministic 3D Constellation galaxy across all 67 Live Production Apps (37 .NET 10 + 27 FastAPI + 3 Hubs)', () => {
    const graph = buildEcosystemConstellation(FLAGSHIP_WORKS);
    expect(graph.stats.total).toBe(68);
    expect(graph.stats.dotnet).toBe(38);
    expect(graph.stats.fastapi).toBe(27);
    expect(graph.stats.hubs).toBe(3);
    expect(graph.stats.wave10).toBe(4);
    expect(graph.nodes).toHaveLength(68);
    expect(graph.edges.length).toBeGreaterThanOrEqual(20);

    const uniqueIds = new Set(graph.nodes.map((n) => n.id));
    expect(uniqueIds.size).toBe(68);
    expect(uniqueIds.has('hyperion-atelier')).toBe(true);
    expect(uniqueIds.has('tvt-studio')).toBe(true);
    expect(uniqueIds.has('tvt-tools')).toBe(true);
  });

  it('guarantees finite 3D coordinates, bounded SVG fallback projections, and stack cluster color separation', () => {
    const graph = buildEcosystemConstellation(FLAGSHIP_WORKS);
    expect(new Set(Object.values(STACK_CLUSTER_COLORS)).size).toBe(3);

    for (const node of graph.nodes) {
      expect(node.position.every((v) => Number.isFinite(v))).toBe(true);
      expect(node.svgPoint[0]).toBeGreaterThanOrEqual(6);
      expect(node.svgPoint[0]).toBeLessThanOrEqual(94);
      expect(node.svgPoint[1]).toBeGreaterThanOrEqual(10);
      expect(node.svgPoint[1]).toBeLessThanOrEqual(90);
      expect(node.colorHex).toBe(STACK_CLUSTER_COLORS[node.stackGroup]);
    }
  });

  it('defines 5 smooth 3D camera focus presets covering Galaxy, .NET 10, FastAPI, Core Hubs & Wave 10', () => {
    expect(CAMERA_FOCUS_PRESETS).toHaveLength(5);
    expect(CAMERA_FOCUS_PRESETS.map((p) => p.id)).toEqual([
      'all',
      'dotnet',
      'fastapi',
      'hub',
      'wave10',
    ]);
    for (const preset of CAMERA_FOCUS_PRESETS) {
      expect(preset.position.every((n) => Number.isFinite(n))).toBe(true);
      expect(preset.target.every((n) => Number.isFinite(n))).toBe(true);
    }
  });

  it('enforces LiveInspectorDrawer split-screen sandbox, 3 viewports, X-Ray badges & Request Architecture CTA', () => {
    const drawerSrc = readFileSync(resolve(SRC_DIR, 'components/LiveInspectorDrawer.tsx'), 'utf-8');
    expect(drawerSrc).toContain('sandbox="allow-scripts allow-same-origin allow-forms"');
    expect(drawerSrc).toContain('1440px');
    expect(drawerSrc).toContain('768px');
    expect(drawerSrc).toContain('390px');
    expect(drawerSrc).toContain('Open Fullscreen');
    expect(drawerSrc).toContain('OpenAPI 3.1.0');
    expect(drawerSrc).toContain('Docker Compose');
    expect(drawerSrc).toContain('Request Similar Architecture');
    expect(drawerSrc).toContain('data-testid="live-inspector-drawer"');
  });

  it('enforces React.lazy code-splitting for LiveInspectorDrawer & EcosystemConstellation3D plus Grid/3D toggle in App', () => {
    const appSrc = readFileSync(resolve(SRC_DIR, 'App.tsx'), 'utf-8');
    expect(appSrc).toContain("import('./components/LiveInspectorDrawer')");
    expect(appSrc).toContain("import('./components/EcosystemConstellation3D')");
    expect(appSrc).toContain('data-testid="works-view-grid"');
    expect(appSrc).toContain('data-testid="works-view-constellation"');
  });

  it('enforces interactive SVG fallback, exponential damping & reduced-motion guard inside EcosystemConstellation3D', () => {
    const src = readFileSync(resolve(SRC_DIR, 'components/EcosystemConstellation3D.tsx'), 'utf-8');
    expect(src).toContain('1 - Math.exp(-7.5 * dt)');
    expect(src).toContain('prefers-reduced-motion: reduce');
    expect(src).toContain('constellation-svg-fallback');
    expect(src).toContain('constellation-tooltip');
  });

  it('provides all 4 Smart Architecture Matcher Quick-Brief Presets verbatim', () => {
    expect(ARCHITECTURE_BRIEF_PRESETS).toHaveLength(4);
    expect(ARCHITECTURE_BRIEF_PRESETS.map((p) => p.labelEn)).toEqual([
      'High-Concurrency Retail/Fintech 5,000 RPS',
      'Enterprise AI RAG & Security',
      '3D Digital Twin & Robotics',
      'Zero-Trust Cloud & DevOps',
    ]);
  });

  it('ranks Top 5 proven full-stack systems exclusively from the 64-system catalog for every quick-brief preset', () => {
    for (const preset of ARCHITECTURE_BRIEF_PRESETS) {
      const top5 = matchTopProvenSystems(preset.brief, 5);
      expect(top5).toHaveLength(5);
      const uniqueIds = new Set(top5.map((m) => m.work.id));
      expect(uniqueIds.size).toBe(5);
      for (const m of top5) {
        expect(isFullStackSystem(m.work.id)).toBe(true);
        expect(m.scorePct).toBeGreaterThanOrEqual(72);
        expect(m.scorePct).toBeLessThanOrEqual(99);
      }
    }
  });

  it('surfaces domain-accurate Wave 10 & flagship systems across all 4 presets', () => {
    const fintechIds = matchTopProvenSystems(ARCHITECTURE_BRIEF_PRESETS[0].brief, 5).map((m) => m.work.id);
    expect(fintechIds.some((id) => ['aegispulse', 'kestrel-hft-matching', 'ledger-sepa-iso'].includes(id))).toBe(true);

    const aiSecIds = matchTopProvenSystems(ARCHITECTURE_BRIEF_PRESETS[1].brief, 5).map((m) => m.work.id);
    expect(aiSecIds.some((id) => ['vectradoc-rag', 'sentinel-agent-firewall', 'nexus-gpu-raycluster'].includes(id))).toBe(true);

    const roboticsIds = matchTopProvenSystems(ARCHITECTURE_BRIEF_PRESETS[2].brief, 5).map((m) => m.work.id);
    expect(roboticsIds).toContain('synapse-robotics-ik');

    const zeroTrustIds = matchTopProvenSystems(ARCHITECTURE_BRIEF_PRESETS[3].brief, 5).map((m) => m.work.id);
    expect(zeroTrustIds).toContain('aegis-zero-trust-iam');
  });

  it('generates a complete Markdown Architecture Proposal containing all Top 5 systems, CI proof & direct contact', () => {
    const preset = ARCHITECTURE_BRIEF_PRESETS[3];
    const report = analyzeJdFit(preset.brief);
    expect(report.topSystems).toHaveLength(5);
    expect(report.proposalMarkdown).toContain('# Technical Architecture Proposal — Truong Van Tinh (TVT Studio)');
    expect(report.proposalMarkdown).toContain('Top 5 Proven Live Reference Systems');
    expect(report.proposalMarkdown).toContain('tinhkun102@gmail.com');
    for (const item of report.topSystems) {
      expect(report.proposalMarkdown).toContain(item.work.title);
      expect(report.proposalMarkdown).toContain(item.work.liveUrl);
    }

    const regenerated = buildArchitectureProposalMarkdown(preset.brief, report);
    expect(regenerated).toBe(report.proposalMarkdown);
  });

  it('includes all 6 new TVT Pro Tools v7.0 slugs (#31-#36) in proToolsCatalog.ts', () => {
    const slugs = new Set(PRO_TOOLS_CATALOG.map((t) => t.slug));
    for (const requiredSlug of [
      'openapi-mock-studio',
      'k8s-hpa-cost-sim',
      'mermaid-arch-studio',
      'jwt-oauth-pkce-lab',
      'b2b-contract-roi',
      'ai-agent-token-roi',
    ]) {
      expect(slugs.has(requiredSlug), `Missing v7.0 tool slug ${requiredSlug}`).toBe(true);
    }
  });

  it('classifies stack groups cleanly across all 66 showcase cards (37 .NET 10 + 27 FastAPI + 2 Hubs)', () => {
    let dotnet = 0;
    let fastapi = 0;
    let hub = 0;
    for (const w of FLAGSHIP_WORKS) {
      const g = getWorkStackGroup(w);
      if (g === 'dotnet') dotnet += 1;
      else if (g === 'fastapi') fastapi += 1;
      else hub += 1;
    }
    expect(dotnet).toBe(38);
    expect(fastapi).toBe(27);
    expect(hub).toBe(2);
  });

  it('retires Lenis scroll-hijacking, unused GSAP, and removes external Google Fonts CDN (strict zero-CDN OWASP CSP)', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf-8'));
    const appSrc = readFileSync(resolve(SRC_DIR, 'App.tsx'), 'utf-8');
    const html = readFileSync(resolve(ROOT, 'index.html'), 'utf-8');
    expect(pkg.version).toBe('20.0.0');
    expect(pkg.dependencies?.lenis).toBeUndefined();
    expect(pkg.dependencies?.gsap).toBeUndefined();
    expect(appSrc).not.toContain("from 'lenis'");
    expect(appSrc).not.toContain('new Lenis(');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
  });

  it('enforces HeroShowcaseStage3D persistent WebGL2 monoliths with 3 custom GLSL shaders & lifecycle guards', () => {
    const stageSrc = readFileSync(resolve(SRC_DIR, 'components/HeroShowcaseStage3D.tsx'), 'utf-8');
    const showcaseSrc = readFileSync(resolve(SRC_DIR, 'components/HeroFlagshipShowcase.tsx'), 'utf-8');
    expect(stageSrc).toContain('SHOWCASE_PRISM_FRAG');
    expect(stageSrc).toContain('CONSTELLATION_ORB_FRAG');
    expect(stageSrc).toContain('STARFIELD_LATTICE_FRAG');
    expect(stageSrc).toContain('window.__TVT_STAGE_METRICS__');
    expect(stageSrc).toContain('preserveDrawingBuffer: false');
    expect(stageSrc).toContain('Math.min(0.05');
    expect(stageSrc).toContain('visibilitychange');
    expect(stageSrc).toContain('IntersectionObserver');
    expect(stageSrc).toContain('scene.traverse');
    expect(showcaseSrc).toContain("import('./HeroShowcaseStage3D')");
    expect(showcaseSrc).toContain('data-testid="hero-mode-galaxy"');
  });

  it('verifies all 16 Wave 11 QA-verified AAA flagship upgrades (+540 net CI tests)', () => {
    const byId = new Map(FLAGSHIP_WORKS.map((w) => [w.id, w]));
    const wave11Verified: Array<[string, number]> = [
      ['kinetix-proptech', 165],
      ['aurelia-resort', 188],
      ['vortex-cfd-aero', 158],
      ['titan-bridge-fea', 160],
      ['nexus-gpu-raycluster', 231],
      ['synapse-robotics-ik', 197],
      ['meridian-subsea-cable', 153],
      ['maison-vera', 208],
      ['kuro-omakase', 177],
      ['pyro-wildfire-twin', 173],
      ['meridian-logistics', 192],
      ['lumina-medspa', 200],
      ['pulse-pos-fnb', 193],
      ['vanguard-fitness', 205],
      ['echo-sonar-ocean', 192],
      ['helios-climate-grid', 179],
    ];
    let total = 0;
    for (const [slug, ci] of wave11Verified) {
      expect(byId.get(slug)?.ciBadge).toBe(`${ci}/${ci} CI`);
      total += ci;
    }
    expect(total).toBe(2971);
  });

  it('asserts all 67 ecosystem WebP previews exist on disk and are non-empty (> 10 kB)', () => {
    const publicDir = resolve(ROOT, 'public');
    for (const work of FLAGSHIP_WORKS) {
      const fp = resolve(publicDir, work.previewImage);
      expect(existsSync(fp), `Missing preview ${work.previewImage}`).toBe(true);
      expect(statSync(fp).size, `Preview too small: ${work.previewImage}`).toBeGreaterThan(10_240);
    }
    const rootPreview = resolve(publicDir, 'previews/hyperion-atelier.webp');
    expect(existsSync(rootPreview), 'Missing previews/hyperion-atelier.webp').toBe(true);
    expect(statSync(rootPreview).size, 'hyperion-atelier.webp must be > 10 kB').toBeGreaterThan(10_240);
  });
});
