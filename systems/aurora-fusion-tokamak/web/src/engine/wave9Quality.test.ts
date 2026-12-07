import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../i18n/translations";
import { deriveRule14Fps } from "../graphics/studioStageRuntime";
import {
  clampTokamakOrbitCamera,
  computeTokamakHallCutaway,
} from "../components/TokamakScene3D";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 9 VIP Pro Ultra & 60 FPS Smoothness Regressions (aurora-fusion-tokamak)", () => {
  it("enforces visibilitychange + IntersectionObserver rAF pause/resume with clamped dt, fenceSync, and exponential lerp", () => {
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    const sceneSrc = readWeb("src/components/TokamakScene3D.tsx");
    expect(runtimeSrc).toContain("visibilitychange");
    expect(runtimeSrc).toContain("document.hidden");
    expect(runtimeSrc).toContain("IntersectionObserver");
    expect(runtimeSrc).toMatch(/threshold:\s*0\.05/);
    expect(runtimeSrc).toContain("preserveDrawingBuffer: false");
    expect(runtimeSrc).toContain("shadowMap.autoUpdate = false");
    expect(runtimeSrc).toContain("fenceSync");
    expect(runtimeSrc).toContain("clientWaitSync");
    expect(runtimeSrc).toContain("scrollingUntilMs");
    expect(runtimeSrc).toContain("fenceIssuedAtMs");
    expect(runtimeSrc).toMatch(/scene\.traverse\s*\(/);
    expect(sceneSrc).toMatch(/1\s*-\s*Math\.exp\(-[\d.]+\s*\*\s*dt\)/);

    // Rule 14 intra-pill unified FPS/ms mathematical invariant across full latency spectrum
    for (const ms of [0.4, 2.5, 8.2, 16.6, 25.0, 48.5, 120.0, 354.6, 1200.0]) {
      const fps = deriveRule14Fps(ms);
      expect(fps).toBeGreaterThanOrEqual(1);
      expect(fps).toBeLessThanOrEqual(Math.min(60, Math.ceil(1000 / Math.max(0.1, ms)) + 2));
    }
  });

  it("supports prefers-reduced-motion in CSS and JS plus smooth GPU compositing properties", () => {
    const css = readWeb("src/styles.css");
    const sceneSrc = readWeb("src/components/TokamakScene3D.tsx");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("overflow-x: clip");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(css).not.toContain("backdrop-filter");
    expect(sceneSrc).toContain("prefers-reduced-motion: reduce");
    expect(sceneSrc).toContain("controls.enableZoom = false");
    expect(sceneSrc).toContain("ev.ctrlKey || ev.metaKey || ev.altKey");
    expect(sceneSrc).not.toMatch(/new\s+THREE\.PointLight/);
    expect(sceneSrc).not.toMatch(/clippingPlanes\s*[:=]/);
  });

  it("exposes VIP Pro Studio keyboard shortcuts (1-4, Space, R, L, ?) ignoring form inputs", () => {
    const appSrc = readWeb("src/App.tsx");
    expect(appSrc).toContain('addEventListener("keydown"');
    expect(appSrc).toContain('target.tagName === "INPUT"');
    expect(appSrc).toContain('target.tagName === "TEXTAREA"');
    expect(appSrc).toContain('target.tagName === "SELECT"');
    expect(appSrc).toContain("isContentEditable");
    expect(appSrc).toContain('e.code === "Space"');
    expect(appSrc).toContain('e.key === "r"');
    expect(appSrc).toContain('e.key === "l"');
    expect(appSrc).toContain('e.key === "?"');
    expect(appSrc).toContain('e.key === "Escape"');
  });

  it("preserves strict OWASP CSP, Vite base path, zero SAST, and zero UI emojis", () => {
    const html = readWeb("index.html");
    const viteCfg = readWeb("vite.config.ts");
    const appSrc = readWeb("src/App.tsx");
    const sceneSrc = readWeb("src/components/TokamakScene3D.tsx");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain('"workbench-deep"');
    expect(viteCfg).toContain('"graphics-aaa"');

    for (const blob of [html, appSrc, sceneSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });

  it("enforces Wave 22 360-degree bioshield hall & camera-tracking cryostat cutaway, inside-pit clearance & CAD controls", () => {
    const heroVis = computeTokamakHallCutaway(11.4, 5.0, 8.6, true);
    expect(heroVis.showLuminaireRing).toBe(true);
    expect(heroVis.showOverheadRings).toBe(true);
    expect(heroVis.showCryoTopLid).toBe(true);
    expect(Math.abs(heroVis.shellRotationY)).toBeLessThan(0.05);

    // 180-degree rear orbit rotates the 90° cutaway window around to face the camera
    const rearVis = computeTokamakHallCutaway(-11.4, 5.0, -8.6, true);
    expect(Math.abs(Math.abs(rearVis.shellRotationY) - Math.PI)).toBeLessThan(0.05);

    const topVis = computeTokamakHallCutaway(4.8, 10.6, 6.2, true);
    expect(topVis.showLuminaireRing).toBe(false);
    expect(topVis.showOverheadRings).toBe(false);
    expect(topVis.showCryoTopLid).toBe(false);

    const closedTop = computeTokamakHallCutaway(4.8, 10.6, 6.2, false);
    expect(closedTop.showCryoTopLid).toBe(true);
    expect(closedTop.shellRotationY).toBe(0);

    // Camera stays strictly inside 15.4m concrete bioshield pilasters & above y=-3.35m floor
    const clamped = clampTokamakOrbitCamera(20, -6.0, 0, 12, -9, -15);
    expect(Math.hypot(clamped.camX, clamped.camZ)).toBeCloseTo(14.35, 3);
    expect(clamped.camY).toBe(-2.55);
    expect(clamped.targetX).toBe(4.2);
    expect(clamped.targetY).toBe(-2.4);
    expect(clamped.targetZ).toBe(-4.2);

    const sceneSrc = readWeb("src/components/TokamakScene3D.tsx");
    const cssSrc = readWeb("src/styles.css");
    expect(sceneSrc).toContain("controls.enablePan = true");
    expect(sceneSrc).toContain("controls.screenSpacePanning = false");
    expect(sceneSrc).toContain('addEventListener("contextmenu"');
    expect(sceneSrc).toContain("lastPinchDist");
    expect(cssSrc).toContain("touch-action: none");
  });
});
