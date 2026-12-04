// @ts-expect-error Node built-in module available in Vitest runtime
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in module available in Vitest runtime
import { dirname, join, resolve } from 'node:path';
// @ts-expect-error Node built-in module available in Vitest runtime
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getTranslations } from '../../i18n/translations';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');

describe('Wave 9 VIP Pro Ultra & 60 FPS Smoothness Guards (Chrono Consensus BFT)', () => {
  const sceneTsx = readFileSync(join(SRC_ROOT, 'components', 'ValidatorRingScene.tsx'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'styles', 'tokens.css'), 'utf-8');

  it('pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt', () => {
    expect(sceneTsx).toContain('visibilitychange');
    expect(sceneTsx).toContain('document.hidden');
    expect(sceneTsx).toContain('IntersectionObserver');
    expect(sceneTsx).toContain('threshold: 0.05');
    expect(sceneTsx).toContain('Math.min(rawDeltaMs / 1000, 0.05)');
  });

  it('uses exponential camera lerp, reduced-motion JS hook, FPS pill & complete dispose', () => {
    expect(sceneTsx).toContain('Math.exp(');
    expect(sceneTsx).toContain('scene.traverse(');
    expect(sceneTsx).toContain('renderer?.dispose()');
    expect(sceneTsx).toContain('fps-telemetry-pill');
    expect(sceneTsx).toContain('prefers-reduced-motion: reduce');
  });

  it('enforces CSS reduced-motion, overscroll-behavior, content-visibility & studio easing', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('overscroll-behavior: contain');
    expect(css).toContain('content-visibility: auto');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
  });

  it('registers bilingual VIP Pro studio keyboard shortcuts ignoring form inputs', () => {
    expect(appTsx).toContain("window.addEventListener('keydown'");
    expect(appTsx).toContain("target.tagName === 'INPUT'");
    expect(appTsx).toContain("event.code === 'Space'");
    expect(appTsx).toContain("event.key === '?'");
    expect(appTsx).toContain('shortcut-legend');
    expect(Object.keys(getTranslations('vi')).sort()).toEqual(
      Object.keys(getTranslations('en')).sort()
    );
  });
});
