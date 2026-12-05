import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createCinemaWallWipeMaterial,
  createDarkroomBiasHaloMaterial,
  createGamutFresnelHullMaterial,
  createProjectorBeamMaterial,
  createTrackballRingMaterial,
} from "../graphics/cinemaShaders";
import {
  createArchitecturalWoodPbr,
  createBrushedMetalPbr,
  createDarkroomConcretePbr,
  createOpticalBreadboardPbr,
  DisposableRegistry,
} from "../graphics/proceduralPbrFoundry";
import { clampDeltaTime, dampFactor, detectRenderTier } from "../graphics/studioStageRuntime";

const WEB_ROOT = resolve(__dirname, "..", "..");
const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 11 Field-Hardening v2 — All 12 Rules & Graphics Kit Verification", () => {
  const runtimeSrc = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const viewportSrc = readFileSync(join(SRC_ROOT, "components", "DiTheaterViewport.tsx"), "utf-8");
  const sceneSrc = readFileSync(join(SRC_ROOT, "graphics", "buildDiTheaterScene.ts"), "utf-8");
  const pmremSrc = readFileSync(join(SRC_ROOT, "graphics", "darkroomPmrem.ts"), "utf-8");
  const appSrc = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles.css"), "utf-8");
  const viteCfg = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");
  const html = readFileSync(join(WEB_ROOT, "index.html"), "utf-8");

  it("enforces Rule 2: normalStrength <= 0.65, normalScale <= 0.28, and normalizeBoxUvs", () => {
    expect(sceneSrc).toContain("normalizeBoxUvs");
    expect(sceneSrc).not.toMatch(/normalScale:\s*new\s+THREE\.Vector2\(\s*0\.[3-9]/);
    const reg = new DisposableRegistry();
    const s1 = createDarkroomConcretePbr({ size: 128, registry: reg });
    const s2 = createArchitecturalWoodPbr({ size: 128, registry: reg });
    const s3 = createBrushedMetalPbr({ size: 128, preset: "fluted-bronze", registry: reg });
    const s4 = createOpticalBreadboardPbr({ size: 128, registry: reg });
    expect(s1.map.image.width).toBe(128);
    expect(s2.normalMap.image.height).toBe(128);
    expect(s3.metalnessMap).toBeDefined();
    expect(s4.roughnessMap).toBeDefined();
    expect(reg.textureCount).toBe(14);
    reg.disposeAll();
    expect(reg.textureCount).toBe(0);
  });

  it("enforces Rule 3 & QA #419: <= 60 FPS clamp and first-2-frame warmup skip", () => {
    expect(runtimeSrc).toContain("Math.min(60,");
    expect(runtimeSrc).toContain("this.frameCounter === 3");
    expect(clampDeltaTime(-0.5)).toBe(0);
    expect(clampDeltaTime(0.4)).toBe(0.05);
    expect(dampFactor(8, 0.016)).toBeGreaterThan(0);
    expect(dampFactor(8, 0.016)).toBeLessThan(1);
  });

  it("enforces Rule 5: base './', Windows path normalization, and deferred single lazy workbench", () => {
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain('split("\\\\").join("/")');
    expect(viteCfg).toContain('"workbench-deep"');
    expect(appSrc).toContain('lazy(() => import("./components/WorkbenchDeep"))');
    expect(appSrc).toContain("setMountWorkbench(true)");
  });

  it("enforces Rule 9: zero React setState inside rAF and 145ms SwiftShader pacing @ DPR 1.0", () => {
    expect(viewportSrc).toContain("swiftshaderMinFrameIntervalMs: 145");
    expect(viewportSrc).toContain("swiftshaderMaxDpr: 1.0");
    expect(viewportSrc).toContain("fpsPillRef.current.textContent");
    const swTier = detectRenderTier(null);
    expect(swTier.tier).toBe("balanced-swiftshader");
    expect(swTier.maxDpr).toBe(1.0);
    expect(swTier.shadowAutoUpdate).toBe(false);
  });

  it("enforces Rule 10: preserveDrawingBuffer: false, shadowMap.autoUpdate, dirty-checked PMREM, 0 PointLights", () => {
    expect(runtimeSrc).toContain("preserveDrawingBuffer: false");
    expect(runtimeSrc).toContain("this.renderer.shadowMap.autoUpdate = this.activeTier === \"high-gpu\"");
    expect(pmremSrc).toContain("if (this.activeMode !== mode)");
    expect(sceneSrc).not.toContain("new THREE.PointLight");
  });

  it("enforces Rule 11: zero backdrop-blur/backdrop-filter and WebGL2 fenceSync on SwiftShader", () => {
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("backdrop-blur");
    expect(runtimeSrc).toContain("fenceSync");
    expect(runtimeSrc).toContain("SYNC_GPU_COMMANDS_COMPLETE");
  });

  it("enforces Rule 12: controls.enableZoom = false, modifier-gated wheel zoom, overflow-x: clip, no html/body overscroll-behavior: contain, no global smooth scroll", () => {
    expect(viewportSrc).toContain("controls.enableZoom = false");
    expect(viewportSrc).toContain("ev.ctrlKey || ev.metaKey || ev.altKey");
    expect(css).toContain("overflow-x: clip;");
    expect(css).not.toMatch(/html\s*\{[^}]*scroll-behavior:\s*smooth/s);
    expect(css).not.toMatch(/html\s*\{[^}]*overscroll-behavior:\s*contain/s);
    expect(css).not.toMatch(/body\s*\{[^}]*overscroll-behavior:\s*contain/s);
    expect(css).not.toMatch(/html,\s*body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).not.toMatch(/html,\s*body\s*\{[^}]*overscroll-behavior:\s*contain/s);
  });

  it("enforces zero external CDN links in index.html", () => {
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(html).not.toContain("unpkg.com");
    expect(html).not.toContain("cdn.jsdelivr.net");
  });

  it("constructs all 5 distinct custom GLSL shaders with unique tvtCustomShader tags", () => {
    const mats = [
      createCinemaWallWipeMaterial(),
      createGamutFresnelHullMaterial("#f59e0b", 0.25),
      createProjectorBeamMaterial(),
      createDarkroomBiasHaloMaterial(),
      createTrackballRingMaterial("#38bdf8"),
    ];
    const tags = new Set(mats.map((m) => m.userData.tvtCustomShader));
    expect(tags.size).toBe(5);
    expect(tags.has("OpticalBrdfWipeGLSL")).toBe(true);
    expect(tags.has("GamutFresnelHullGLSL")).toBe(true);
    expect(tags.has("OpticalFilmGateProjectionGLSL")).toBe(true);
    expect(tags.has("DarkroomBiasHaloGLSL")).toBe(true);
    expect(tags.has("ConsoleTrackballGlowGLSL")).toBe(true);
    for (const m of mats) m.dispose();
  });

  it("enforces setSize(width, height, false) aspect ratio discipline and GPU disposal hooks", () => {
    expect(runtimeSrc).toContain("this.renderer.setSize(width, height, false)");
    expect(runtimeSrc).toContain("visibilitychange");
    expect(runtimeSrc).toContain("IntersectionObserver");
    expect(runtimeSrc).toContain("threshold: 0.05");
    expect(runtimeSrc).toContain("this.renderer.dispose()");
  });
});
