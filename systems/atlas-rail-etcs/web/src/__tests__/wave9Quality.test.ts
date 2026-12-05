import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 9 + Wave 11 VIP Pro Ultra & 60 FPS Smoothness Regressions (atlas-rail-etcs)', () => {
  it('enforces visibilitychange + IntersectionObserver rAF pause/resume with clamped dt and exponential lerp', () => {
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    expect(runtimeSrc).toContain('visibilitychange');
    expect(runtimeSrc).toContain('document.hidden');
    expect(runtimeSrc).toContain('IntersectionObserver');
    expect(runtimeSrc).toMatch(/threshold:\s*0\.05/);
    expect(runtimeSrc).toMatch(/Math\.min\([\s\S]*?0\.05\)/);
    expect(runtimeSrc).toMatch(/1\s*-\s*Math\.exp\(-/);
    expect(runtimeSrc).toMatch(/devicePixelRatio/);
    expect(runtimeSrc).toMatch(/scene\.traverse\s*\(/);
  });

  it('supports prefers-reduced-motion in CSS and JS plus smooth GPU compositing properties', () => {
    const css = readWeb('src/index.css');
    const engineSrc = readWeb('src/engine/alpineCorridor3dEngine.ts');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('overscroll-behavior: contain');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(engineSrc).toContain('prefers-reduced-motion: reduce');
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
    const engineSrc = readWeb('src/engine/alpineCorridor3dEngine.ts');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain('Content-Security-Policy');
    expect(html.toLowerCase()).not.toContain('unsafe-eval');
    expect(viteCfg).toContain("base: '/atlas-rail-etcs/'");

    for (const blob of [html, appSrc, engineSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
