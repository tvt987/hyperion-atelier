import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { assertRule14Consistency, ClientPerfTelemetryGuard } from '../graphics/clientPerfTelemetryGuard';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

describe('Wave 11 AAA & Rules 1-14 Hardening Regressions (ledger-sepa-iso)', () => {
  it('enforces complete Three.js scene.traverse geometry/material/texture disposal and WebGL2 fenceSync', () => {
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const stageSrc = readWeb('src/components/ClearingHub3D.tsx');
    expect(runtimeSrc).toMatch(/this\.scene\.traverse\s*\(/);
    expect(runtimeSrc).toContain('geo?.dispose()');
    expect(runtimeSrc).toContain('material.dispose()');
    expect(runtimeSrc).toContain('tex.dispose()');
    expect(runtimeSrc).toContain('this.renderer.dispose()');
    expect(runtimeSrc).toContain('preserveDrawingBuffer: false');
    expect(runtimeSrc).toContain('fenceSync');
    expect(runtimeSrc).toContain('SYNC_STATUS');
    expect(stageSrc).toContain('bootRuntime.dispose()');
  });

  it('pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt and modifier-only wheel zoom', () => {
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const stageSrc = readWeb('src/components/ClearingHub3D.tsx');
    expect(runtimeSrc).toContain('visibilitychange');
    expect(runtimeSrc).toContain('document.hidden');
    expect(runtimeSrc).toContain('IntersectionObserver');
    expect(runtimeSrc).toMatch(/threshold:\s*0\.05/);
    expect(runtimeSrc).toMatch(/Math\.min\(Math\.max\(rawDtSeconds,\s*0\),\s*maxDt\)/);
    expect(runtimeSrc).toMatch(/1\s*-\s*Math\.exp\(/);
    expect(runtimeSrc).toMatch(/devicePixelRatio/);
    expect(stageSrc).toContain('!(e.ctrlKey || e.metaKey || e.altKey)');
  });

  it('enforces Rule 11/12/14 CSS & ClientPerfTelemetryGuard invariants (overflow-x: clip, 0 backdrop-blur, unclamped endFrame, skipFirstN: 6)', () => {
    const css = readWeb('src/styles.css');
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const appSrc = readWeb('src/App.tsx');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('overflow-x: clip');
    expect(css).not.toContain('backdrop-filter');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(runtimeSrc).toContain('prefers-reduced-motion: reduce');
    expect(runtimeSrc).toContain('skipFirstN: 6');
    expect(runtimeSrc).toContain('this.telemetryGuard.endFrame(t1)');
    expect(runtimeSrc).not.toContain('boundedEnd');
    expect(appSrc).not.toContain('window.scrollTo');

    const guard = new ClientPerfTelemetryGuard({ skipFirstN: 6, tierLabel: 'SW' });
    for (let i = 0; i < 6; i++) {
      guard.beginFrame(i * 10);
      expect(guard.endFrame(i * 10 + 2.1)).toBe(false);
    }
    guard.beginFrame(100);
    expect(guard.endFrame(102.2)).toBe(true);
    guard.skipNextFrames(2);
    guard.beginFrame(110);
    expect(guard.endFrame(135.0)).toBe(false);
    guard.beginFrame(140);
    expect(guard.endFrame(155.0)).toBe(false);
    guard.beginFrame(160);
    expect(guard.endFrame(162.4)).toBe(true);
    const snap = guard.getSnapshot();
    expect(snap.sampleCount).toBe(2);
    expect(snap.displayedFps).toBe(60);
    expect(assertRule14Consistency(snap.displayedFps, snap.displayedMs)).toBe(true);
  });

  it('exposes Studio keyboard shortcuts with form-input ignore guard', () => {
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

  it('enforces strict OWASP CSP, relative Vite base ./, Windows slash norm, zero SAST, and zero UI emojis', () => {
    const html = readWeb('index.html');
    const viteCfg = readWeb('vite.config.ts');
    const appSrc = readWeb('src/App.tsx');
    const sceneSrc = readWeb('src/graphics/frankfurtSepaScene.ts');
    const stageSrc = readWeb('src/components/ClearingHub3D.tsx');
    const wbSrc = readWeb('src/components/DeepWorkbench.tsx');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain('Content-Security-Policy');
    expect(html.toLowerCase()).not.toContain('unsafe-eval');
    expect(viteCfg).toContain("base: './'");
    expect(viteCfg).toContain("id.split('\\\\').join('/')");
    expect(viteCfg).toContain("return 'workbench-deep'");

    for (const blob of [html, appSrc, sceneSrc, stageSrc, wbSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });
});
