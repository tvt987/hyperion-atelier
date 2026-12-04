import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 9 VIP Pro Ultra & 60 FPS Smoothness Regressions (ledger-sepa-iso)', () => {
  it('enforces complete Three.js scene.traverse geometry/material/texture dispose on unmount', () => {
    const sceneSrc = readWeb('src/components/ClearingHub3D.tsx');
    expect(sceneSrc).toMatch(/scene\.traverse\s*\(/);
    expect(sceneSrc).toContain('geo.dispose()');
    expect(sceneSrc).toContain('material.dispose()');
    expect(sceneSrc).toContain('tex.dispose()');
    expect(sceneSrc).toContain('controls.dispose()');
    expect(sceneSrc).toContain('renderer?.dispose()');
  });

  it('pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt', () => {
    const sceneSrc = readWeb('src/components/ClearingHub3D.tsx');
    expect(sceneSrc).toContain('visibilitychange');
    expect(sceneSrc).toContain('document.hidden');
    expect(sceneSrc).toContain('IntersectionObserver');
    expect(sceneSrc).toMatch(/threshold:\s*0\.05/);
    expect(sceneSrc).toMatch(/Math\.min\([^)]*0\.05\)/);
    expect(sceneSrc).toMatch(/1\s*-\s*Math\.exp\(-[\d.]+\s*\*\s*dt\)/);
    expect(sceneSrc).toMatch(/devicePixelRatio[^)]*2/);
  });

  it('supports prefers-reduced-motion in both CSS and Three.js runtime', () => {
    const css = readWeb('src/styles.css');
    const sceneSrc = readWeb('src/components/ClearingHub3D.tsx');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('overscroll-behavior: contain');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(sceneSrc).toContain('prefers-reduced-motion: reduce');
  });

  it('exposes VIP Pro Studio keyboard shortcuts with form-input ignore guard', () => {
    const appSrc = readWeb('src/App.tsx');
    expect(appSrc).toContain("addEventListener('keydown'");
    expect(appSrc).toContain("target.tagName === 'INPUT'");
    expect(appSrc).toContain("target.tagName === 'TEXTAREA'");
    expect(appSrc).toContain("target.tagName === 'SELECT'");
    expect(appSrc).toContain('isContentEditable');
    expect(appSrc).toContain("e.code === 'Space'");
    expect(appSrc).toContain("e.key === 'r'");
    expect(appSrc).toContain("e.key === 'l'");
    expect(appSrc).toContain("e.key === '?'");
    expect(appSrc).toContain("e.key === 'Escape'");
  });

  it('preserves strict OWASP CSP, Vite base path, zero SAST, and zero UI emojis', () => {
    const html = readWeb('index.html');
    const viteCfg = readWeb('vite.config.ts');
    const appSrc = readWeb('src/App.tsx');
    const sceneSrc = readWeb('src/components/ClearingHub3D.tsx');
    const hubSrc = readWeb('src/components/Hub3DTab.tsx');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain('Content-Security-Policy');
    expect(html.toLowerCase()).not.toContain('unsafe-eval');
    expect(viteCfg).toContain("base: '/ledger-sepa-iso/'");

    for (const blob of [html, appSrc, sceneSrc, hubSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
