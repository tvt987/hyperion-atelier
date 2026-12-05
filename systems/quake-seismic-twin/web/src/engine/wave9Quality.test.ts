import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 9 VIP Pro Ultra & 60 FPS Smoothness Regressions (quake-seismic-twin)', () => {
  it('replaces hard .set() camera preset snaps with silky exponential lerp', () => {
    const vpSrc = readWeb('src/components/Seismic3DViewport.tsx');
    const literalCamSets = vpSrc.match(/camera\.position\.set\s*\(\s*[-+]?\d+(?:\.\d+)?\s*,/g) ?? [];
    expect(literalCamSets.length).toBe(0);
    expect(vpSrc).toMatch(/1\s*-\s*Math\.exp\(-[\d.]+\s*\*\s*dt\)/);
    expect(vpSrc).toContain('camera.position.lerp(');
    expect(vpSrc).toContain('controls.target.lerp(');
  });

  it('pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt and full dispose', () => {
    const vpSrc = readWeb('src/components/Seismic3DViewport.tsx');
    const rtSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const combined = `${vpSrc}\n${rtSrc}`;
    expect(combined).toContain('visibilitychange');
    expect(combined).toContain('document.hidden');
    expect(combined).toContain('IntersectionObserver');
    expect(combined).toMatch(/threshold:\s*0\.05/);
    expect(combined).toMatch(/Math\.min\([^)]*0\.05\)/);
    expect(combined).toMatch(/devicePixelRatio/);
    expect(combined).toMatch(/scene\.traverse\s*\(/);
    expect(rtSrc).toContain('swiftshaderMaxDpr');
    expect(rtSrc).toMatch(/renderer\.setSize\([^,]+,\s*[^,]+,\s*false\)/);
  });

  it('supports prefers-reduced-motion in CSS and JS plus GPU compositing rules', () => {
    const css = readWeb('src/styles/observatory.css');
    const vpSrc = readWeb('src/components/Seismic3DViewport.tsx');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('overscroll-behavior: contain');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(vpSrc).toContain('prefers-reduced-motion: reduce');
  });

  it('exposes VIP Pro Studio keyboard shortcuts (1-4, Space, R, L, ?) ignoring form inputs', () => {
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
    const vpSrc = readWeb('src/components/Seismic3DViewport.tsx');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain('Content-Security-Policy');
    expect(html.toLowerCase()).not.toContain('unsafe-eval');
    expect(viteCfg).toContain("base: './'");

    for (const blob of [html, appSrc, vpSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
