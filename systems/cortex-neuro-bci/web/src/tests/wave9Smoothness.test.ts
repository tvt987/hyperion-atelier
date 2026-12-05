import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 11 Smoothness, Lifecycle & Field-Hardening Guards (Cortex Neuro BCI)", () => {
  const sceneTsx = readFileSync(join(SRC_ROOT, "components", "CorticalViewport3D.tsx"), "utf-8");
  const runtimeTs = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles.css"), "utf-8");

  it("pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt", () => {
    expect(runtimeTs).toContain("visibilitychange");
    expect(runtimeTs).toContain("document.hidden");
    expect(runtimeTs).toContain("IntersectionObserver");
    expect(runtimeTs).toContain("threshold: 0.05");
    expect(runtimeTs).toContain("clampDeltaTime");
  });

  it("uses exponential camera lerp, reduced-motion JS hook, FPS pill & complete dispose", () => {
    expect(sceneTsx).toContain("Math.exp(");
    expect(runtimeTs).toContain("this.scene.traverse(");
    expect(runtimeTs).toContain("this.renderer.dispose()");
    expect(sceneTsx).toContain("fps-telemetry-pill");
    expect(sceneTsx).toContain("prefers-reduced-motion: reduce");
  });

  it("enforces CSS reduced-motion, inner-only overscroll-behavior, content-visibility & Rule 12 clip", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("overflow-x: clip");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    // Rule 11: ZERO backdrop-filter / backdrop-blur anywhere
    expect(css).not.toMatch(/backdrop-filter\s*:/i);
  });

  it("registers bilingual studio keyboard shortcuts ignoring form inputs", () => {
    expect(appTsx).toContain('window.addEventListener("keydown"');
    expect(appTsx).toContain('target.tagName === "INPUT"');
    expect(appTsx).toContain('event.code === "Space"');
    expect(appTsx).toContain('event.key === "?"');
    expect(appTsx).toContain("shortcut-legend");
    expect(Object.keys(TRANSLATIONS.vi.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.en.shortcuts).sort(),
    );
  });
});
