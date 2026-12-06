import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ECOSYSTEM_MANIFEST, PORTFOLIO_AUDIT_SUMMARY } from '../../data/atelierContent';
import {
  buildCascadeDeepLink,
  decodeCascadeState,
  DEFAULT_CASCADE_INPUT,
  encodeCascadeState,
  evaluateFederatedCascade,
  projectEuclideanCappedSimplex,
} from '../federatedCascadeKernel';

const ROOT = process.cwd();
const SRC_DIR = resolve(ROOT, 'src');

function collectSrcCodeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__' || entry === 'node_modules') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectSrcCodeFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry) && !entry.includes('.test.')) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(txt: string): string {
  return txt
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('HYPERION ATELIER v20.0 — 4-Domain Crisis War-Room, Anti-Lag Guards & Single Manifest', () => {
  it('unifies ecosystem counts from ECOSYSTEM_MANIFEST (67 Live Works / 64 Systems / 38 Pro Tools / v20.0)', () => {
    expect(ECOSYSTEM_MANIFEST.osVersion).toBe('v20.0');
    expect(ECOSYSTEM_MANIFEST.studioVersion).toBe('v18.0');
    expect(ECOSYSTEM_MANIFEST.toolsVersion).toBe('v9.0');
    expect(ECOSYSTEM_MANIFEST.totalLiveWorks).toBe(68);
    expect(ECOSYSTEM_MANIFEST.showcaseCardsCount).toBe(67);
    expect(ECOSYSTEM_MANIFEST.fullStackSystemsCount).toBe(65);
    expect(ECOSYSTEM_MANIFEST.proToolsCount).toBe(38);
    expect(PORTFOLIO_AUDIT_SUMMARY.versionBadge).toBe('v20.0');
    expect(PORTFOLIO_AUDIT_SUMMARY.proToolsSummary).toBe('38 Pro Tools v9.0');
  });

  it('evaluates 4-domain Red Sea vs Suez cascade physics & Euclidean capped-simplex projection accurately', () => {
    const calm = evaluateFederatedCascade({ ...DEFAULT_CASCADE_INPUT, redSeaCrisisActive: false });
    const crisis = evaluateFederatedCascade({ ...DEFAULT_CASCADE_INPUT, redSeaCrisisActive: true });

    expect(calm.logistics.route).toBe('suez');
    expect(crisis.logistics.route).toBe('cape-of-good-hope');
    expect(crisis.subsea.deltaRttMs).toBeGreaterThan(120);
    expect(crisis.logistics.transitDays).toBeGreaterThan(calm.logistics.transitDays);
    expect(crisis.esg.deltaVoyageCo2Tonnes).toBeGreaterThan(1500);
    // Cape 1.12x Southern Ocean wave-added drag strictly increases attained IMO CII per DWT-nm
    expect(crisis.esg.attainedCiiGCo2PerDwtNm).toBeGreaterThan(calm.esg.attainedCiiGCo2PerDwtNm);

    expect(Math.abs(crisis.fintech.weightSum - 1)).toBeLessThan(1e-12);
    for (let i = 0; i < 5; i++) {
      expect(crisis.fintech.weights[i]).toBeGreaterThanOrEqual(0);
    }
    expect(crisis.fintech.weights[4]).toBeLessThanOrEqual(0.15 + 1e-12);

    const w = projectEuclideanCappedSimplex([0.9, -0.4, 0.3, 0.2, 0.8], [1, 1, 1, 1, 0.15]);
    const sum = w[0] + w[1] + w[2] + w[3] + w[4];
    expect(Math.abs(sum - 1)).toBeLessThan(1e-12);
    expect(w[1]).toBe(0);
    expect(w[4]).toBeCloseTo(0.15, 12);
  });

  it('hardens ?cascade= Base64URL codec & allowlisted dual-host handoff links against prototype pollution', () => {
    const token = encodeCascadeState({ vesselSpeedKnots: 19.5, redSeaCrisisActive: true });
    const decoded = decodeCascadeState(token);
    expect(decoded.valid).toBe(true);
    expect(decoded.state.vesselSpeedKnots).toBe(19.5);

    const pollutedJson = '{"__proto__":{"polluted":true},"vesselSpeedKnots":16}';
    const pollutedToken = Buffer.from(pollutedJson, 'utf-8').toString('base64url');
    const bad = decodeCascadeState(pollutedToken);
    expect(bad.valid).toBe(false);
    expect(bad.rejectedKeys).toContain('__proto__');

    const localLink = buildCascadeDeepLink('meridian-subsea-cable', DEFAULT_CASCADE_INPUT, '127.0.0.1');
    expect(localLink.startsWith('./systems/meridian-subsea-cable/?cascade=')).toBe(true);

    const prodLink = buildCascadeDeepLink('zenith-wealth-fintech', DEFAULT_CASCADE_INPUT, 'tvt987.github.io');
    expect(prodLink.startsWith('https://tvt987.github.io/zenith-wealth-fintech/?cascade=')).toBe(true);

    expect(() =>
      buildCascadeDeepLink('evil-target' as never, DEFAULT_CASCADE_INPUT, 'localhost')
    ).toThrow();
  });

  it('eliminates MeshPhysicalMaterial, PointLight, SVG feGaussianBlur/feTurbulence, hard dpr=2 & wires modal pause', () => {
    const code = collectSrcCodeFiles(SRC_DIR)
      .map((fp) => stripComments(readFileSync(fp, 'utf-8')))
      .join('\n');

    expect(code).not.toMatch(/new\s+(?:THREE\.)?MeshPhysicalMaterial\b/);
    expect(code).not.toMatch(/new\s+(?:THREE\.)?PointLight\b/);
    expect(code).not.toMatch(/<feGaussianBlur|<feTurbulence|<feDisplacementMap/);
    expect(code).not.toMatch(/Math\.min\(\s*(?:window\.)?devicePixelRatio[^,]*,\s*2(?:\.0)?\s*\)/);
    expect(code).not.toMatch(/backdrop-blur(?!-none)/);

    const appSrc = readFileSync(resolve(SRC_DIR, 'App.tsx'), 'utf-8');
    const hero3dSrc = readFileSync(resolve(SRC_DIR, 'components/HeroShowcaseStage3D.tsx'), 'utf-8');
    expect(appSrc).toContain('tvt:pause-bg-webgl');
    expect(appSrc).toContain('useDeferredValue');
    expect(appSrc).toContain('startTransition');
    expect(hero3dSrc).toContain('tvt:pause-bg-webgl');
  });
});
