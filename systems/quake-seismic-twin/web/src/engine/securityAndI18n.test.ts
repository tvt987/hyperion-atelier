import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = path.resolve(__dirname, '../..');
const SRC_ROOT = path.resolve(__dirname, '..');

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

function flattenKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'object' && v !== null) {
      keys.push(...flattenKeys(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

function collectStringValues(obj: unknown): string[] {
  if (typeof obj === 'string') return [obj];
  if (typeof obj !== 'object' || obj === null) return [];
  return Object.values(obj).flatMap((v) => collectStringValues(v));
}

describe('OWASP Security, Strict CSP & Zero-SAST Compliance', () => {
  it('enforces strict CSP meta tag with zero unsafe-eval in index.html', () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf-8');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain('unsafe-eval');
    expect(html).not.toContain('cdn.jsdelivr');
    expect(html).not.toContain('fonts.googleapis.com');
  });

  it('configures Vite relative base path ./ and manualChunks splitting with Windows normalization', () => {
    const viteCfg = fs.readFileSync(path.join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain("base: './'");
    expect(viteCfg).toContain('manualChunks');
    expect(viteCfg).toContain('three-vendor');
    expect(viteCfg).toContain('react-vendor');
    expect(viteCfg).toContain('graphics-aaa');
    expect(viteCfg).toContain('workbench-deep');
    expect(viteCfg).toContain("id.replace(/\\\\/g, '/')");
  });

  it('contains zero dangerous DOM/JS sinks across all source files', () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThanOrEqual(7);
    const forbiddenPatterns = [
      /\bdangerouslySetInnerHTML\b/,
      /\.innerHTML\s*=/,
      /\.outerHTML\s*=/,
      /\bdocument\.write\s*\(/,
      /\beval\s*\(/,
      /\bnew\s+Function\s*\(/,
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      for (const rx of forbiddenPatterns) {
        expect(rx.test(content), `Forbidden sink ${rx} found in ${file}`).toBe(false);
      }
    }
  });

  it('uses React.lazy code splitting in App.tsx and replaceChildren in StageRuntime', () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, 'App.tsx'), 'utf-8');
    const vpSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/Seismic3DViewport.tsx'), 'utf-8');
    const rtSrc = fs.readFileSync(path.join(SRC_ROOT, 'graphics/studioStageRuntime.ts'), 'utf-8');
    expect(appSrc).toContain('lazy(');
    expect(appSrc).toContain('Suspense');
    expect(rtSrc).toContain('replaceChildren(');
    expect(vpSrc).toContain('OrbitControls');
  });
});

describe('Bilingual EN/VI i18n Parity & Zero-Emoji Discipline', () => {
  it('maintains 100% identical nested key structure between EN and VI dictionaries', () => {
    const enKeys = flattenKeys(TRANSLATIONS.en);
    const viKeys = flattenKeys(TRANSLATIONS.vi);
    expect(enKeys.length).toBeGreaterThan(90);
    expect(viKeys).toEqual(enKeys);
  });

  it('has non-empty translations across every EN and VI key', () => {
    for (const locale of ['en', 'vi'] as const) {
      const values = collectStringValues(TRANSLATIONS[locale]);
      expect(values.every((v) => v.trim().length > 0)).toBe(true);
    }
  });

  it('contains zero UI emojis across all source files and translations', () => {
    const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = collectSourceFiles(SRC_ROOT);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(emojiRx.test(content), `UI emoji found in ${file}`).toBe(false);
    }
  });

  it('uses observatory alabaster daylight palette tokens in observatory.css', () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, 'styles/observatory.css'), 'utf-8').toLowerCase();
    expect(css).toContain('#f8faf9');
    expect(css).toContain('#ffffff');
    expect(css).toContain('#dce7e3');
    expect(css).toContain('#0f766e');
    expect(css).toContain('#4f46e5');
    expect(css).toContain('#e11d48');
    expect(css).toContain('#d97706');
  });

  it('defines distinct English and Vietnamese labels for persistent A3 workbench drawers and sky moods', () => {
    expect(TRANSLATIONS.en.drawerTabs.eew).toBe('EEW');
    expect(TRANSLATIONS.en.drawerTabs.lrb).toBe('LRB Lab');
    expect(TRANSLATIONS.en.drawerTabs.compare).toBe('Compare');
    expect(TRANSLATIONS.en.drawerTabs.export).toBe('Export');
    expect(TRANSLATIONS.vi.drawerTabs.eew).not.toBe(TRANSLATIONS.en.drawerTabs.eew);
    expect(TRANSLATIONS.vi.drawerTabs.lrb).not.toBe(TRANSLATIONS.en.drawerTabs.lrb);
    expect(TRANSLATIONS.vi.drawerTabs.compare).not.toBe(TRANSLATIONS.en.drawerTabs.compare);
    expect(TRANSLATIONS.vi.drawerTabs.export).not.toBe(TRANSLATIONS.en.drawerTabs.export);
    expect(TRANSLATIONS.vi.viewport.skyPresets.coastal).not.toBe(
      TRANSLATIONS.en.viewport.skyPresets.coastal
    );
  });
});
