import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = resolve(__dirname, "../..");

describe("Wave 9 + Wave 11 60 FPS Smoothness & SwiftShader Parity Guards (PyroTwin)", () => {
  const runtimeTs = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const engineTs = readFileSync(join(SRC_ROOT, "engines", "sierraCanyonEngine.ts"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "terrain-dark.css"), "utf-8");

  it("pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt <= 0.05s", () => {
    expect(runtimeTs).toContain("visibilitychange");
    expect(runtimeTs).toContain("document.hidden");
    expect(runtimeTs).toContain("IntersectionObserver");
    expect(runtimeTs).toContain("threshold: 0.05");
    expect(runtimeTs).toContain("clampDeltaTime(rawDtSec, 0.05)");
  });

  it("enforces renderer.setSize(w, h, false), 512px PCFShadowMap SW / 2048px GPU, exponential damping & full dispose", () => {
    expect(runtimeTs).toContain("this.renderer.setSize(width, height, false)");
    expect(runtimeTs).toContain("shadowMapSize: 512");
    expect(runtimeTs).toContain("THREE.PCFShadowMap");
    expect(runtimeTs).toContain("THREE.PCFSoftShadowMap");
    expect(runtimeTs).toContain("this.scene.traverse(");
    expect(runtimeTs).toContain("this.renderer.dispose()");
    expect(runtimeTs).toContain("__TVT_STAGE_METRICS__");
    expect(engineTs).toContain("dampFactor(");
    expect(appTsx).toContain("fps-telemetry-pill");
  });

  it("enforces CSS reduced-motion, overscroll-behavior, content-visibility and studio easing", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
  });

  it("registers studio keyboard shortcuts ignoring form inputs", () => {
    expect(appTsx).toContain('window.addEventListener("keydown"');
    expect(appTsx).toContain('target.tagName === "INPUT"');
    expect(appTsx).toContain('event.code === "Space"');
    expect(appTsx).toContain('event.key === "?"');
    expect(appTsx).toContain("shortcut-legend");
  });
});
