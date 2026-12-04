import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 9 VIP Pro Ultra, P0 Smooth Camera Lerp & 60 FPS Guards (Echo Sonar)", () => {
  const sceneTsx = readFileSync(join(SRC_ROOT, "components", "BathymetryCanvas3D.tsx"), "utf-8");
  const swathTsx = readFileSync(join(SRC_ROOT, "components", "Swath3DTab.tsx"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf-8");

  it("replaces P0 hard camera preset .set() snaps with exponential smooth lerp", () => {
    // Only the single initial mount setup should call camera.position.set() or controls.target.set()
    const camSetMatches = sceneTsx.match(/camera\.position\.set\(/g) ?? [];
    const targetSetMatches = sceneTsx.match(/controls\.target\.set\(/g) ?? [];
    expect(camSetMatches.length).toBe(1);
    expect(targetSetMatches.length).toBe(1);
    expect(sceneTsx).toContain("Math.exp(");
    expect(sceneTsx).toContain("camera.position.lerp(targetCamPos");
    expect(sceneTsx).toContain("controls.target.lerp(targetCamLook");
  });

  it("pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt", () => {
    expect(sceneTsx).toContain("visibilitychange");
    expect(sceneTsx).toContain("document.hidden");
    expect(sceneTsx).toContain("IntersectionObserver");
    expect(sceneTsx).toContain("threshold: 0.05");
    expect(sceneTsx).toContain("Math.min(rawDeltaMs / 1000, 0.05)");
    expect(sceneTsx).toContain("prefers-reduced-motion: reduce");
    expect(sceneTsx).toContain("scene.traverse(");
    expect(sceneTsx).toContain("renderer.dispose()");
    expect(swathTsx).toContain("fps-telemetry-pill");
  });

  it("enforces CSS reduced-motion, overscroll-behavior, content-visibility & studio easing", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
  });

  it("registers bilingual VIP Pro studio keyboard shortcuts ignoring form inputs", () => {
    expect(appTsx).toContain('window.addEventListener("keydown"');
    expect(appTsx).toContain('target.tagName === "INPUT"');
    expect(appTsx).toContain('event.code === "Space"');
    expect(appTsx).toContain('event.key === "?"');
    expect(appTsx).toContain("shortcut-legend");
    expect(Object.keys(TRANSLATIONS.vi.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.shortcuts).sort()
    );
  });
});
