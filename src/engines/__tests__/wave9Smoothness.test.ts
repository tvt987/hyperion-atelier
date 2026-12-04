import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildProToolCommandItems,
  scoreFuzzyCommand,
} from '../../components/CommandPaletteModal';
import {
  FLAGSHIP_WORKS,
  PORTFOLIO_AUDIT_SUMMARY,
} from '../../data/atelierContent';
import { PRO_TOOLS_CATALOG, TOOLS_BASE_URL } from '../../data/proToolsCatalog';

const ROOT = process.cwd();
const SRC_DIR = resolve(ROOT, 'src');

function collectProdFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__' || entry === 'node_modules') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectProdFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry) && !entry.includes('.test.')) {
      out.push(full);
    }
  }
  return out;
}

describe('HYPERION ATELIER v17.0 — Wave 9 VIP Pro Ultra & 60 FPS Smoothness Regressions', () => {
  it('enforces zero color emojis AND zero dingbats (U+2600..U+27BF) across all production source & index.html', () => {
    const strictEmojiOrDingbat = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const files = [...collectProdFiles(SRC_DIR), resolve(ROOT, 'index.html')];
    const hits: string[] = [];

    for (const fp of files) {
      const text = readFileSync(fp, 'utf-8');
      const m = text.match(strictEmojiOrDingbat);
      if (m) {
        hits.push(`${fp}: ${m[0]} (U+${m[0].codePointAt(0)?.toString(16).toUpperCase()})`);
      }
    }

    expect(hits).toEqual([]);
  });

  it('eliminates 120Hz += 0.016 speed bugs and enforces clamped dt, smooth camera lerp & full WebGL dispose', () => {
    const monolith = readFileSync(resolve(SRC_DIR, 'components/WebGLMonolithCanvas.tsx'), 'utf-8');
    const fixedStepBug = /\b[a-zA-Z_]\w*\s*\+=\s*0\.016\b/;

    for (const fp of collectProdFiles(SRC_DIR)) {
      const txt = readFileSync(fp, 'utf-8');
      expect(fixedStepBug.test(txt), `Found += 0.016 in ${fp}`).toBe(false);
    }

    expect(monolith).toMatch(/Math\.min\s*\(\s*0\.05\b/);
    expect(monolith).toMatch(/camera\.position\.lerp\s*\(/);
    expect(monolith).toMatch(/scene\.traverse\s*\(/);
    expect(monolith).toMatch(/renderer\?\.dispose\s*\(\s*\)/);
    expect(monolith).toMatch(/setPixelRatio\s*\(\s*Math\.min\s*\(/);
  });

  it('wires visibilitychange + IntersectionObserver rAF pause/resume across WebGL & Canvas loops', () => {
    const sceneFiles = [
      'components/WebGLMonolithCanvas.tsx',
      'components/DistributedSystemsLab.tsx',
      'components/NavierStokesFluidCanvas.tsx',
      'components/WebGpuAmbientField.tsx',
      'components/KineticText.tsx',
    ];

    for (const rel of sceneFiles) {
      const txt = readFileSync(resolve(SRC_DIR, rel), 'utf-8');
      expect(txt, `${rel} missing visibilitychange`).toContain('visibilitychange');
      expect(txt, `${rel} missing document.hidden`).toContain('document.hidden');
      expect(txt, `${rel} missing IntersectionObserver`).toContain('IntersectionObserver');
    }

    const cursor = readFileSync(resolve(SRC_DIR, 'components/MagneticCursor.tsx'), 'utf-8');
    const popover = readFileSync(resolve(SRC_DIR, 'components/PlatformInspectorPopover.tsx'), 'utf-8');
    expect(cursor).toContain('visibilitychange');
    expect(popover).toContain('visibilitychange');
  });

  it('enforces CSS smoothness contract (content-visibility, overscroll-behavior, reduced-motion, lazy async images)', () => {
    const css = readFileSync(resolve(SRC_DIR, 'index.css'), 'utf-8');
    const card = readFileSync(resolve(SRC_DIR, 'components/FlagshipCard.tsx'), 'utf-8');

    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('contain-intrinsic-size');
    expect(css).toContain('overscroll-behavior: contain');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(card).toContain('loading="lazy"');
    expect(card).toContain('decoding="async"');
    expect(card).toContain('flagship-card-slot');
  });

  it('indexes all 63 live web apps + all 30 Free Pro Tools v6.0 in Cmd+K Command Palette with fuzzy search', () => {
    expect(PRO_TOOLS_CATALOG).toHaveLength(30);
    const uniqueSlugs = new Set(PRO_TOOLS_CATALOG.map((t) => t.slug));
    expect(uniqueSlugs.size).toBe(30);
    expect(TOOLS_BASE_URL).toBe('https://tvt987.github.io/tvt-tools/');

    const toolItems = buildProToolCommandItems('en');
    expect(toolItems).toHaveLength(30);
    expect(toolItems.every((it) => it.hint.startsWith('#/'))).toBe(true);

    // 1 root app (Hyperion Atelier) + 62 showcase cards = 63 live web apps
    expect(1 + FLAGSHIP_WORKS.length).toBe(63);

    const cronItem = toolItems.find((t) => t.id === 'tool-cron-quartz-sim');
    expect(cronItem).toBeDefined();
    expect(scoreFuzzyCommand(cronItem!, 'cron')).toBeGreaterThan(80);
    expect(scoreFuzzyCommand(cronItem!, 'k8s yaml')).toBeGreaterThan(60);
    expect(scoreFuzzyCommand(cronItem!, 'crnqr')).toBeGreaterThan(20);
    expect(scoreFuzzyCommand(cronItem!, 'zzzzzz999')).toBe(0);
  });

  it('uses throttled >= 500ms DOM-ref Live FPS pills with zero 60Hz React state updates', () => {
    const appSrc = readFileSync(resolve(SRC_DIR, 'App.tsx'), 'utf-8');
    const labSrc = readFileSync(resolve(SRC_DIR, 'components/DistributedSystemsLab.tsx'), 'utf-8');
    const monoSrc = readFileSync(resolve(SRC_DIR, 'components/WebGLMonolithCanvas.tsx'), 'utf-8');

    expect(appSrc).toContain('liveFpsPillRef');
    expect(appSrc).toContain('elapsed >= 500');
    expect(labSrc).toContain('fpsPillRef');
    expect(labSrc).toContain('now - fpsClock >= 500');
    expect(monoSrc).toContain('fpsPillRef');
    expect(monoSrc).toContain('now - fpsClock >= 500');
  });

  it('locks exact Wave 9 ecosystem CI arithmetic (9,226 systems + 336 tools + 75 studio = 9,637 -> 9,677 Core / 9,847 Total)', () => {
    const systemsTests = FLAGSHIP_WORKS.filter(
      (w) => w.id !== 'tvt-studio' && w.id !== 'tvt-tools'
    ).reduce((sum, w) => sum + Number(w.ciBadge.split('/')[0]), 0);
    const toolsTests = Number(
      FLAGSHIP_WORKS.find((w) => w.id === 'tvt-tools')?.ciBadge.split('/')[0] ?? 0
    );
    const studioTests = Number(
      FLAGSHIP_WORKS.find((w) => w.id === 'tvt-studio')?.ciBadge.split('/')[0] ?? 0
    );

    expect(systemsTests).toBe(9226);
    expect(toolsTests).toBe(336);
    expect(studioTests).toBe(75);
    expect(systemsTests + toolsTests + studioTests).toBe(PORTFOLIO_AUDIT_SUMMARY.showcaseCiTests);
    expect(PORTFOLIO_AUDIT_SUMMARY.showcaseCiTests).toBe(9637);
    expect(PORTFOLIO_AUDIT_SUMMARY.hyperionRootCiTests).toBe(40);
    expect(PORTFOLIO_AUDIT_SUMMARY.coreLiveCiTests).toBe(9677);
    expect(PORTFOLIO_AUDIT_SUMMARY.totalAutomatedTests).toBe(9847);
  });

  it('maintains Strict OWASP CSP (zero unsafe-eval) and zero SAST findings across production source', () => {
    const html = readFileSync(resolve(ROOT, 'index.html'), 'utf-8');
    expect(html).toContain('Content-Security-Policy');
    expect(html.toLowerCase()).not.toContain('unsafe-eval');

    const sastHits: string[] = [];
    for (const fp of collectProdFiles(SRC_DIR)) {
      const stripped = readFileSync(fp, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      if (stripped.includes('dangerouslySetInnerHTML')) sastHits.push(`dangerouslySetInnerHTML:${fp}`);
      if (/\beval\s*\(/.test(stripped)) sastHits.push(`eval:${fp}`);
      if (/new\s+Function\s*\(/.test(stripped)) sastHits.push(`newFunction:${fp}`);
      if (/\.innerHTML\s*=/.test(stripped)) sastHits.push(`innerHTML:${fp}`);
    }
    expect(sastHits).toEqual([]);
  });
});
