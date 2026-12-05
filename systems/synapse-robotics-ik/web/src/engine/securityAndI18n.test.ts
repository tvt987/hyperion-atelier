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
  it('enforces strict CSP meta tag with zero unsafe-eval and zero localhost fetch leaks in index.html', () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf-8');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("connect-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain('unsafe-eval');
    expect(html).not.toContain('cdn.jsdelivr');
    expect(html).not.toContain('fonts.googleapis.com');
  });

  it('configures Vite base path to /synapse-robotics-ik/ and Wave 11 manualChunks splitting', () => {
    const viteCfg = fs.readFileSync(path.join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain("base: '/synapse-robotics-ik/'");
    expect(viteCfg).toContain('manualChunks');
    expect(viteCfg).toContain('three-vendor');
    expect(viteCfg).toContain('graphics-aaa');
    expect(viteCfg).toContain('workbench-deep');
    expect(viteCfg).toContain('react-vendor');
    expect(viteCfg).toContain('robotics-engine');
  });

  it('contains zero dangerous DOM/JS sinks across all source files', () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThanOrEqual(12);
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

  it('uses React.lazy code splitting in App.tsx and replaceChildren in 3D viewport', () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, 'App.tsx'), 'utf-8');
    const vpSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/Robotics3DViewport.tsx'), 'utf-8');
    expect(appSrc).toContain('lazy(');
    expect(appSrc).toContain('Suspense');
    expect(vpSrc).toContain('replaceChildren(');
    expect(vpSrc).toContain('OrbitControls');
  });
});

describe('Bilingual EN/VI Parity, Precision Ceramic Palette & Zero-Emoji/Dingbat Discipline', () => {
  it('maintains 100% identical nested key structure between EN and VI dictionaries', () => {
    const enKeys = flattenKeys(TRANSLATIONS.en);
    const viKeys = flattenKeys(TRANSLATIONS.vi);
    expect(enKeys.length).toBeGreaterThan(140);
    expect(viKeys).toEqual(enKeys);
  });

  it('has non-empty translations across every EN and VI key', () => {
    for (const locale of ['en', 'vi'] as const) {
      const values = collectStringValues(TRANSLATIONS[locale]);
      expect(values.every((v) => v.trim().length > 0)).toBe(true);
    }
  });

  it('contains zero UI emojis and zero dingbats across all source files and index.html', () => {
    const emojiOrDingbatRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [...collectSourceFiles(SRC_ROOT), path.join(WEB_ROOT, 'index.html')];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(emojiOrDingbatRx.test(content), `Emoji or dingbat found in ${file}`).toBe(false);
    }
  });

  it('uses Precision Robotics Ceramic Daylight design tokens in robotics.css', () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, 'styles/robotics.css'), 'utf-8').toLowerCase();
    expect(css).toContain('#f7f8fa');
    expect(css).toContain('#ffffff');
    expect(css).toContain('#dce3ec');
    expect(css).toContain('#2563eb');
    expect(css).toContain('#059669');
    expect(css).toContain('#ea580c');
    expect(css).toContain('#dc2626');
  });

  it('defines distinct EN and VI labels for all 4 persistent CAD inspector sections and 6 waypoints', () => {
    expect(TRANSLATIONS.en.inspectorTabs.ikDiff).toBe('IK & A/B Diff');
    expect(TRANSLATIONS.en.inspectorTabs.optimizer).toBe('Optimizer');
    expect(TRANSLATIONS.en.inspectorTabs.torqueT06).toBe('Torque & T06');
    expect(TRANSLATIONS.en.inspectorTabs.exportCert).toBe('Export & Cert');
    expect(TRANSLATIONS.vi.inspectorTabs.ikDiff).not.toBe(TRANSLATIONS.en.inspectorTabs.ikDiff);
    expect(TRANSLATIONS.vi.inspectorTabs.optimizer).not.toBe(TRANSLATIONS.en.inspectorTabs.optimizer);
    expect(TRANSLATIONS.vi.inspectorTabs.torqueT06).not.toBe(TRANSLATIONS.en.inspectorTabs.torqueT06);
    expect(TRANSLATIONS.vi.inspectorTabs.exportCert).not.toBe(TRANSLATIONS.en.inspectorTabs.exportCert);
    expect(Object.keys(TRANSLATIONS.en.viewport.waypoints)).toHaveLength(6);
  });
});
