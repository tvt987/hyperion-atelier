import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  METERS_TO_SCENE,
  SEAFLOOR_GRID_SEGMENTS,
  depthToSceneY,
  pelagicDepthToY,
  pelagicYToDepth,
} from "./abyssalSceneEngine";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "..", "..");
const SRC_ROOT = resolve(__dirname, "..");

describe("Wave 11 AAA 3D Craft, Field-Hardening & Anti-Clone Architecture Guards", () => {
  const engineTs = readFileSync(join(SRC_ROOT, "engine", "abyssalSceneEngine.ts"), "utf-8");
  const shadersTs = readFileSync(join(SRC_ROOT, "graphics", "abyssalSonarShaders.ts"), "utf-8");
  const runtimeTs = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
  const stageTsx = readFileSync(join(SRC_ROOT, "components", "BathymetryCanvas3D.tsx"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const viteTs = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf-8");

  it("enforces seafloor terrain grid cap <= 112x112 and baked 512x512 DataTexture", () => {
    expect(SEAFLOOR_GRID_SEGMENTS).toBeLessThanOrEqual(112);
    expect(engineTs).toContain("bakeSiteBathymetryDataTexture(initialState.sitePreset, 512)");
    expect(engineTs).toContain("new THREE.DataTexture(");
  });

  it("mounts cached ObsidianLabPMREM IBL and 4+ custom WebGL2 GLSL shaders", () => {
    expect(engineTs).toContain("new ObsidianLabPMREM(");
    expect(shadersTs).toContain("BathymetrySonarGLSL");
    expect(shadersTs).toContain("HydrothermalPlumeGLSL");
    expect(shadersTs).toContain("WaterFresnelGLSL");
    expect(shadersTs).toContain("VolumetricFieldGLSL:mbes-swath");
    expect(shadersTs).toContain("#include <tonemapping_fragment>");
    expect(shadersTs).toContain("#include <colorspace_fragment>");
  });

  it("uses sculpted Lathe/Extrude/InstancedMesh craft with planar UV normalization and subtle normals", () => {
    expect(engineTs).toContain("LatheGeometry");
    expect(engineTs).toContain("ExtrudeGeometry");
    expect(engineTs).toContain("InstancedMesh");
    expect(engineTs).toContain("normalizePlanarUvs(");
    expect(engineTs).toContain("LineSegments");
    expect(engineTs).not.toContain("clearcoat");
    expect(engineTs).not.toContain("new THREE.PointLight(");
    expect(engineTs).toContain("normalStrength: 0.52");
    expect(engineTs).toContain("normalScale: new THREE.Vector2(0.18, 0.18)");
  });

  it("hardens StudioStageRuntime for SwiftShader DPR 1.0, 512px PCFShadowMap & real CPU timing", () => {
    expect(runtimeTs).toContain("maxDpr: 1.0");
    expect(runtimeTs).toContain("shadowMapSize: 512");
    expect(runtimeTs).toContain("THREE.PCFShadowMap");
    expect(runtimeTs).toContain("renderer.setSize(width, height, false)");
    expect(runtimeTs).toContain("canvas.style.width = '100%'");
    expect(runtimeTs).toContain("canvas.style.height = '100%'");
    expect(runtimeTs).toContain("cpuWorkMsEma");
    expect(runtimeTs).toContain("window.__TVT_STAGE_METRICS__");
  });

  it("retires the Wave 8-10 4-tab unmounting shell in favor of Persistent A3 Theater", () => {
    expect(appTsx).toContain("BathymetryCanvas3D");
    expect(appTsx).toContain("AcousticsWorkbenchDrawer");
    expect(appTsx).not.toContain("Swath3DTab");
    expect(appTsx).not.toContain("SofarRaysTab");
    expect(appTsx).not.toContain("SonarBudgetTab");
    expect(appTsx).not.toContain("MissionExportTab");
    expect(stageTsx).toContain("replaceChildren()");
  });

  it("enforces normalized path manualChunks splitting <= 5 T=0 chunks in vite.config.ts", () => {
    expect(viteTs).toContain('base: "/echo-sonar-ocean/"');
    expect(viteTs).toContain('id.replace(/\\\\/g, "/")');
    expect(viteTs).toContain('"graphics-aaa"');
    expect(viteTs).toContain('"workbench-deep"');
    expect(viteTs).toContain('"three"');
  });

  it("maps pelagic depth-to-scene-Y and back monotonically without NaN", () => {
    const y0 = pelagicDepthToY(0);
    const y1000 = pelagicDepthToY(1000);
    const y3500 = pelagicDepthToY(3500);
    expect(y0).toBeGreaterThan(y1000);
    expect(y1000).toBeGreaterThan(y3500);
    expect(pelagicYToDepth(y1000)).toBeCloseTo(1000, -1);
    expect(depthToSceneY(2500)).toBeGreaterThan(depthToSceneY(3800));
    expect(METERS_TO_SCENE).toBeGreaterThan(0);
  });

  it("keeps EN and VI drawer/rail labels concise to prevent truncation", () => {
    const enTabs = Object.values(TRANSLATIONS.en.drawer).slice(0, 4);
    const viTabs = Object.values(TRANSLATIONS.vi.drawer).slice(0, 4);
    for (const lbl of [...enTabs, ...viTabs]) {
      expect(lbl.length).toBeLessThanOrEqual(10);
    }
    expect(css).toContain("overflow-x: hidden");
    expect(css).toContain("@media (max-width: 960px)");
    expect(css).toContain("@media print");
  });
});
