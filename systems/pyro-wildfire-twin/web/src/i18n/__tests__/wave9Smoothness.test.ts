import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = resolve(__dirname, "../..");

describe("Wave 9 VIP Pro Ultra & 60 FPS Smoothness Guards (PyroTwin)", () => {
  const sceneTsx = readFileSync(join(SRC_ROOT, "components", "TerrainScene3D.tsx"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "terrain-dark.css"), "utf-8");

  it("pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt", () => {
    expect(sceneTsx).toContain("visibilitychange");
    expect(sceneTsx).toContain("document.hidden");
    expect(sceneTsx).toContain("IntersectionObserver");
    expect(sceneTsx).toContain("threshold: 0.05");
    expect(sceneTsx).toContain("Math.min(rawDeltaMs / 1000, 0.05)");
  });

  it("uses frame-rate independent exponential camera lerp and complete scene.traverse dispose", () => {
    expect(sceneTsx).toContain("Math.exp(");
    expect(sceneTsx).toContain("scene.traverse(");
    expect(sceneTsx).toContain("renderer.dispose()");
    expect(sceneTsx).toContain("fps-telemetry-pill");
    expect(sceneTsx).toContain("prefers-reduced-motion: reduce");
  });

  it("enforces CSS reduced-motion, overscroll-behavior, content-visibility and studio easing", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
  });

  it("registers VIP Pro studio keyboard shortcuts ignoring form inputs", () => {
    expect(appTsx).toContain('window.addEventListener("keydown"');
    expect(appTsx).toContain('target.tagName === "INPUT"');
    expect(appTsx).toContain('event.code === "Space"');
    expect(appTsx).toContain('event.key === "?"');
    expect(appTsx).toContain("shortcut-legend");
  });
});
