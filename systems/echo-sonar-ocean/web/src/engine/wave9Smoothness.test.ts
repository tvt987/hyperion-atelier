import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../i18n/translations";

const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 9+11 VIP Pro Ultra, P0 Smooth Camera Lerp & 60 FPS Guards (Echo Sonar)", () => {
  const engineTs = readFileSync(join(SRC_ROOT, "engine", "abyssalSceneEngine.ts"), "utf-8");
  const runtimeTs = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf-8");

  it("replaces P0 hard camera preset .set() snaps with exponential smooth lerp", () => {
    const camSetMatches = engineTs.match(/this\.camera\.position\.set\(/g) ?? [];
    const targetSetMatches = engineTs.match(/this\.controls\.target\.set\(/g) ?? [];
    expect(camSetMatches.length).toBe(1);
    expect(targetSetMatches.length).toBe(1);
    expect(engineTs).toContain("Math.exp(");
    expect(engineTs).toContain("this.camera.position.lerp(this.targetCamPos");
    expect(engineTs).toContain("this.controls.target.lerp(this.targetCamLook");
  });

  it("pauses rAF on document.visibilitychange and IntersectionObserver with clamped dt", () => {
    expect(runtimeTs).toContain("visibilitychange");
    expect(runtimeTs).toContain("document.hidden");
    expect(runtimeTs).toContain("IntersectionObserver");
    expect(runtimeTs).toContain("threshold: 0.05");
    expect(runtimeTs).toContain("clampDeltaTime(rawDtSec, 0.05)");
    expect(engineTs).toContain("prefers-reduced-motion: reduce");
    expect(runtimeTs).toContain("this.scene.traverse(");
    expect(runtimeTs).toContain("this.renderer.dispose()");
    expect(appTsx).toContain("fps-telemetry-pill");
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
