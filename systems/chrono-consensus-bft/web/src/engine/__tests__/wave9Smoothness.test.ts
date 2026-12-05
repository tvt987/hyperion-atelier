// @ts-expect-error Node built-in module available in Vitest runtime
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in module available in Vitest runtime
import { dirname, join, resolve } from 'node:path';
// @ts-expect-error Node built-in module available in Vitest runtime
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ClientPerfTelemetryGuard,
  assertRule14Consistency,
  formatTelemetryPill
} from '../../graphics/clientPerfTelemetryGuard';
import { getTranslations } from '../../i18n/translations';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');
const WEB_ROOT = resolve(SRC_ROOT, '..');

describe('Wave 11 Field-Hardening Rules 1-14 & 60 FPS Telemetry Guards (Chrono Consensus BFT)', () => {
  const runtimeTs = readFileSync(join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf-8');
  const sceneTs = readFileSync(join(SRC_ROOT, 'graphics', 'ConsensusObservatoryScene.ts'), 'utf-8');
  const shadersTs = readFileSync(join(SRC_ROOT, 'graphics', 'bftShaders.ts'), 'utf-8');
  const stageTsx = readFileSync(join(SRC_ROOT, 'components', 'ConsensusObservatoryStage.tsx'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'styles', 'tokens.css'), 'utf-8');
  const viteCfg = readFileSync(join(WEB_ROOT, 'vite.config.ts'), 'utf-8');
  const indexHtml = readFileSync(join(WEB_ROOT, 'index.html'), 'utf-8');

  it('enforces Rule 3 & Rule 14 unified CPU-work FPS guard with 3-frame warmup skip', () => {
    const fakeEl = { textContent: null as string | null };
    const guard = new ClientPerfTelemetryGuard({ skipFirstN: 3, windowSize: 8, domUpdateStride: 1, tierLabel: 'SW' });
    guard.bindElement(fakeEl);
    expect(fakeEl.textContent).toBe('WARMUP | SW');

    // First 3 frames (shader compile warmup) MUST be skipped
    for (let i = 0; i < 3; i++) {
      guard.beginFrame(i * 100);
      expect(guard.endFrame(i * 100 + 85)).toBe(false);
    }
    expect(guard.getSnapshot().warmupFramesSkipped).toBe(3);

    // 4th frame records clean 2.4ms CPU render time -> 60 FPS · 2.4ms | SW
    guard.beginFrame(500);
    expect(guard.endFrame(502.4)).toBe(true);
    const snap = guard.getSnapshot();
    expect(snap.displayedFps).toBe(60);
    expect(snap.displayedMs).toBe(2.4);
    expect(assertRule14Consistency(snap.displayedFps, snap.displayedMs)).toBe(true);
    expect(formatTelemetryPill(snap)).toBe('60 FPS \u00B7 2.4ms | SW');
    expect(fakeEl.textContent).toBe('60 FPS \u00B7 2.4ms | SW');

    // Rejects contradictory intra-pill combinations
    expect(assertRule14Consistency(51, 354.6)).toBe(false);
    expect(assertRule14Consistency(65, 2.0)).toBe(false);
    expect(assertRule14Consistency(60, 0)).toBe(false);
    guard.dispose();
  });

  it('enforces Rule 5 relative base, Windows slash normalization, and deferred workbench-deep chunk', () => {
    expect(viteCfg).toContain("base: './'");
    expect(viteCfg).toContain("id.split('\\\\').join('/')");
    expect(viteCfg).toContain("'workbench-deep'");
    expect(appTsx).toContain("lazy(() => import('./components/WorkbenchDeep'))");
    expect(appTsx).toContain('220');
  });

  it('enforces Rule 10 preserveDrawingBuffer:false, shadowMap.autoUpdate, fenceSync & zero PointLights', () => {
    expect(runtimeTs).toContain('preserveDrawingBuffer: false');
    expect(runtimeTs).toContain('shadowMap.autoUpdate');
    expect(runtimeTs).toContain('fenceSync');
    expect(runtimeTs).toContain('setSize(width, height, false)');
    expect(sceneTs).not.toContain('new THREE.PointLight');
  });

  it('enforces Rule 11 zero backdrop-filter/blur and strict OWASP CSP without unsafe-eval', () => {
    expect(css).not.toContain('backdrop-filter:');
    expect(css).not.toContain('-webkit-backdrop-filter');
    expect(indexHtml).toContain('Content-Security-Policy');
    expect(indexHtml).not.toContain('unsafe-eval');
  });

  it('enforces Rule 12 Anti-Scroll-Trap: enableZoom=false, modifier-gated wheel, clip overflow, no body contain', () => {
    expect(sceneTs).toContain('this.controls.enableZoom = false');
    expect(sceneTs).toContain('ev.ctrlKey || ev.metaKey || ev.altKey');
    expect(css).toContain('overflow-x: clip');
    expect(css).not.toContain('scroll-behavior: smooth');
    // overscroll-behavior: contain MUST be restricted to .scroll-contain, never html/body
    const htmlBodyBlock = css.slice(css.indexOf('html,'), css.indexOf('button,'));
    expect(htmlBodyBlock).not.toContain('overscroll-behavior');
    expect(css).toContain('.scroll-contain');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).not.toContain('content-visibility: auto');
  });

  it('enforces Rule 13 5-ray Hero Line-of-Sight & registers all 5 bespoke BFT GLSL shaders', () => {
    expect(runtimeTs).toContain('evaluateHeroLineOfSight');
    expect(runtimeTs).toContain('heroLineOfSightClear');
    expect(shadersTs).toContain('PacketStreamBusGLSL');
    expect(shadersTs).toContain('QuorumWaveRingGLSL');
    expect(shadersTs).toContain('QcPrismCoreGLSL');
    expect(shadersTs).toContain('PartitionFirewallGLSL');
    expect(shadersTs).toContain('SlashingLightningGLSL');
    expect(stageTsx).toContain('fps-telemetry-pill');
  });

  it('maintains 100% EN/VI translation key parity, keyboard shortcuts, and zero UI emojis', () => {
    expect(appTsx).toContain("window.addEventListener('keydown'");
    expect(appTsx).toContain("target.tagName === 'INPUT'");
    expect(appTsx).toContain("event.code === 'Space'");
    expect(appTsx).toContain("event.key === '?'");
    expect(appTsx).toContain('shortcut-legend');

    const en = getTranslations('en');
    const vi = getTranslations('vi');
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    for (const val of [...Object.values(en), ...Object.values(vi)]) {
      expect(emojiRe.test(val)).toBe(false);
    }
  });
});
