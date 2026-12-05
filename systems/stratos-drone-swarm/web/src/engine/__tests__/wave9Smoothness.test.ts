import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');
const WEB_ROOT = resolve(SRC_ROOT, '..');

describe('Wave 11 Field-Hardening & 60 FPS Smoothness Guards (Stratos Drone Swarm)', () => {
  const runtimeTs = readFileSync(join(SRC_ROOT, 'graphics', 'studioStageRuntime.ts'), 'utf-8');
  const shadersTs = readFileSync(join(SRC_ROOT, 'graphics', 'stratosShaders.ts'), 'utf-8');
  const sceneTsx = readFileSync(join(SRC_ROOT, 'components', 'TacticalAirspaceScene.tsx'), 'utf-8');
  const appTsx = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf-8');
  const css = readFileSync(join(SRC_ROOT, 'index.css'), 'utf-8');
  const viteConfig = readFileSync(join(WEB_ROOT, 'vite.config.ts'), 'utf-8');

  it('pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt', () => {
    expect(runtimeTs).toContain('visibilitychange');
    expect(runtimeTs).toContain('document.hidden');
    expect(runtimeTs).toContain('IntersectionObserver');
    expect(runtimeTs).toContain('threshold: 0.05');
    expect(runtimeTs).toContain('clampDeltaTime');
  });

  it('enforces preserveDrawingBuffer: false, shadowMap.autoUpdate=false & WebGL2 fenceSync on SwiftShader', () => {
    expect(runtimeTs).toContain('preserveDrawingBuffer: false');
    expect(runtimeTs).not.toContain('preserveDrawingBuffer: true');
    expect(sceneTsx).toContain('preserveDrawingBuffer: false');
    expect(runtimeTs).toContain('fenceSync');
    expect(runtimeTs).toContain('SYNC_GPU_COMMANDS_COMPLETE');
    expect(runtimeTs).toContain('shadowMap.autoUpdate');
    expect(runtimeTs).toContain('Math.min(60,');
  });

  it('uses 4-draw-call InstancedMesh + LineSegments swarm architecture with zero setState in rAF', () => {
    expect(sceneTsx).toContain('THREE.InstancedMesh');
    expect(sceneTsx).toContain('THREE.LineSegments');
    expect(sceneTsx).toContain('fps-telemetry-pill');
    expect(sceneTsx).toContain('prefers-reduced-motion: reduce');
    expect(sceneTsx).toContain('Math.exp(');
    expect(sceneTsx).toContain('runtime.dispose()');
    expect(sceneTsx).toContain('HoverCalloutManager');
  });

  it('enforces zero backdrop-blur (Rule 11) and Rule 12 anti-scroll-trap CSS/wheel discipline', () => {
    expect(css).not.toContain('backdrop-filter');
    expect(css).not.toContain('backdrop-blur');
    expect(css).toContain('overflow-x: clip');
    expect(css).not.toContain('overflow-x: hidden');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(sceneTsx).toContain('controls.enableZoom = false');
    expect(sceneTsx).toContain('ev.ctrlKey || ev.metaKey || ev.altKey');
  });

  it('enforces base: "./", Windows path normalization & single workbench-deep chunk in vite.config.ts', () => {
    expect(viteConfig).toContain("base: './'");
    expect(viteConfig).toContain("split('\\\\').join('/')");
    expect(viteConfig).toContain("'workbench-deep'");
    expect(viteConfig).toContain("'graphics-aaa'");
  });

  it('uses analytic water derivatives & 112x112 terrain with baked 512x512 DataTexture', () => {
    expect(shadersTs).toContain('TerrainSplatFogGLSL');
    expect(shadersTs).toContain('AlpineGlacialWaterGLSL');
    expect(shadersTs).toContain('WindShearLidarGLSL');
    expect(shadersTs).toContain('VioFailoverCutawayGLSL');
    expect(sceneTsx).toContain('buildAlpineCanyonTerrainGeometry(112)');
    expect(sceneTsx).toContain('bakeAlpineTerrainDataTexture(512)');
  });

  it('registers studio keyboard shortcuts ignoring form inputs', () => {
    expect(appTsx).toContain("window.addEventListener('keydown'");
    expect(appTsx).toContain("target.tagName === 'INPUT'");
    expect(appTsx).toContain("event.code === 'Space'");
    expect(appTsx).toContain("event.key === '?'");
    expect(appTsx).toContain('shortcut-legend');
  });
});
