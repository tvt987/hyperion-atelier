import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

const SOURCE_FILES = [
  "index.html",
  "src/App.tsx",
  "src/main.tsx",
  "src/components/SuperPodFabric3D.tsx",
  "src/components/TopologyHierarchyRail.tsx",
  "src/components/NcclFlamegraphDock.tsx",
  "src/components/NocInspectorDrawer.tsx",
  "src/components/ProjectDocsDrawer.tsx",
  "src/docs/docsCatalog.ts",
  "src/engine/fabricEngine.ts",
  "src/engine/clusterTopologyEngine.ts",
  "src/engine/apiClient.ts",
  "src/engine/superpodHall3dEngine.ts",
  "src/engine/superpodActivityDirector.ts",
  "src/engine/superpodAudioFoley.ts",
  "src/engine/superpodGuidedTour.ts",
  "src/graphics/superpodShaders.ts",
  "src/graphics/livingSuperpodActors.ts",
  "src/graphics/proceduralPmrem.ts",
  "src/graphics/proceduralPbrFoundry.ts",
  "src/graphics/glslShaderLibrary.ts",
  "src/graphics/studioStageRuntime.ts",
  "src/graphics/spatialToolsOverlay.ts",
  "src/i18n/translations.ts",
  "src/styles/cryoCopper.css",
];

describe("Wave 9 + Wave 11 AAA Visual, Persistent NOC Workbench & OWASP Security Regressions", () => {
  it("uses silky exponential camera damping without literal camera.position.set snaps", () => {
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    const literalCamSets = engSrc.match(/camera\.position\.set\s*\(\s*[-+]?\d+(?:\.\d+)?\s*,/g) ?? [];
    expect(literalCamSets).toHaveLength(0);
    expect(runtimeSrc).toMatch(/1\s*-\s*Math\.exp\(-/);
    expect(engSrc).toContain("camera.position.lerp(");
    expect(engSrc).toContain("controls.target.lerp(");
    expect(engSrc).toContain("enableDamping = true");
  });

  it("implements SUPERPOD, BLADE-MACRO, NVSWITCH, RING-FLOW, and CDU-MANIFOLD camera presets", () => {
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(engSrc).toContain("SUPERPOD");
    expect(engSrc).toContain("BLADE-MACRO");
    expect(engSrc).toContain("NVSWITCH");
    expect(engSrc).toContain("RING-FLOW");
    expect(engSrc).toContain("CDU-MANIFOLD");
  });

  it("wires ObsidianLabPMREM + ClinicalDaylightPMREM IBL, PBR foundry, Raycaster, and custom GLSL shaders", () => {
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(engSrc).toContain("ObsidianLabPMREM");
    expect(engSrc).toContain("ClinicalDaylightPMREM");
    expect(engSrc).toContain("createBrushedMetalPbr");
    expect(engSrc).toContain("createCopperPcbPbr");
    expect(engSrc).toContain("createOpticalBreadboardPbr");
    expect(engSrc).toContain("createVolumetricFieldMaterial");
    expect(engSrc).toContain("createSectionCutawayMaterial");
    expect(engSrc).toContain("createSuperPodFloorMaterial");
    expect(engSrc).toContain("createNvlinkBackplaneMaterial");
    expect(engSrc).toContain("raycaster.setFromCamera");
    expect(engSrc).toContain("ExtrudeGeometry");
    expect(engSrc).toContain("LatheGeometry");
    expect(engSrc).toContain("InstancedMesh");
  });

  it("pauses rAF on visibilitychange and IntersectionObserver(0.05) with clamped dt and exhaustive disposal", () => {
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(runtimeSrc).toContain("visibilitychange");
    expect(runtimeSrc).toContain("document.hidden");
    expect(runtimeSrc).toContain("IntersectionObserver");
    expect(runtimeSrc).toMatch(/threshold:\s*0\.05/);
    expect(runtimeSrc).toContain("clampDeltaTime");
    expect(runtimeSrc).toContain("window.__TVT_STAGE_METRICS__");
    expect(runtimeSrc).toContain("scene.traverse");
    expect(engSrc).toContain("renderer.renderLists.dispose()");
    expect(engSrc).toContain("runtime.dispose()");
  });

  it("never unmounts the 3D SuperPOD canvas across inspector drawer switches (Anti-Clone Gate)", () => {
    const appSrc = readWeb("src/App.tsx");
    expect(appSrc).toContain("<SuperPodFabric3D");
    expect(appSrc).not.toContain('activeTab === "superpod" &&');
    expect(appSrc).toContain("NocInspectorDrawer");
    expect(appSrc).toContain("NcclFlamegraphDock");
    expect(appSrc).toContain("TopologyHierarchyRail");
  });

  it("updates Live FPS / Frame-Time telemetry pill via throttled 500ms DOM ref", () => {
    const stageSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(stageSrc).toContain("fpsRef");
    expect(stageSrc).toContain("fpsRef.current.textContent");
    expect(engSrc).toContain("now - fpsLastStamp >= 500");
  });

  it("supports prefers-reduced-motion in CSS and JS plus GPU compositing rules", () => {
    const css = readWeb("src/styles/cryoCopper.css");
    const engSrc = readWeb("src/engine/superpodHall3dEngine.ts");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(engSrc).toContain("prefers-reduced-motion: reduce");
    expect(engSrc).toContain("matchMedia");
  });

  it("uses Datacenter Cryo-Copper Dark palette tokens", () => {
    const css = readWeb("src/styles/cryoCopper.css").toLowerCase();
    expect(css).toContain("#090b10");
    expect(css).toContain("#121622");
    expect(css).toContain("#f59e0b");
    expect(css).toContain("#06b6d4");
    expect(css).toContain("#10b981");
    expect(css).toContain("#ec4899");
  });

  it("exposes NOC War-Room keyboard shortcuts (1-5, Space, C, T, R, L, ?, Esc) guarded from form inputs", () => {
    const appSrc = readWeb("src/App.tsx");
    expect(appSrc).toContain('addEventListener("keydown"');
    expect(appSrc).toContain('target.tagName === "INPUT"');
    expect(appSrc).toContain('target.tagName === "TEXTAREA"');
    expect(appSrc).toContain('target.tagName === "SELECT"');
    expect(appSrc).toContain("isContentEditable");
    expect(appSrc).toContain('e.code === "Space"');
    expect(appSrc).toContain('e.key === "c"');
    expect(appSrc).toContain('e.key === "t"');
    expect(appSrc).toContain('e.key === "r"');
    expect(appSrc).toContain('e.key === "l"');
    expect(appSrc).toContain('e.key === "?"');
    expect(appSrc).toContain('e.key === "Escape"');
  });

  it("lazy-loads workbench modules with React.lazy + Suspense and configures Vite base + manualChunks", () => {
    const appSrc = readWeb("src/App.tsx");
    const viteCfg = readWeb("vite.config.ts");
    expect(appSrc).toContain("lazy(() => import(");
    expect(appSrc).toContain("<Suspense");
    expect(viteCfg).toContain('base: "/nexus-gpu-raycluster/"');
    expect(viteCfg).toContain("manualChunks");
    expect(viteCfg).toContain("graphics-aaa");
  });

  it("enforces strict OWASP CSP without unsafe-eval or external CDN assets", () => {
    const html = readWeb("index.html");
    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("base-uri 'self'");
    expect(html).not.toMatch(/https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)/i);
  });

  it.each(SOURCE_FILES)("passes zero SAST, zero UI emojis, and zero dingbats in %s", (rel) => {
    const content = readWeb(rel);
    const emojiAndDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(content).not.toMatch(emojiAndDingbatRe);
    expect(content).not.toContain("dangerouslySetInnerHTML");
    expect(content).not.toMatch(/(?<![A-Za-z0-9_$.])eval\s*\(/);
    expect(content).not.toMatch(/\bnew\s+Function\s*\(/);
    expect(content).not.toContain(".innerHTML");
    expect(content).not.toContain("document.write(");
  });

  it("maintains full 1:1 EN and VI translation key parity with zero empty strings", () => {
    const flatten = (obj: unknown, prefix = ""): Record<string, string> => {
      const out: Record<string, string> = {};
      if (obj && typeof obj === "object") {
        for (const [k, v] of Object.entries(obj)) {
          const key = prefix ? `${prefix}.${k}` : k;
          if (typeof v === "string") {
            out[key] = v;
          } else {
            Object.assign(out, flatten(v, key));
          }
        }
      }
      return out;
    };
    const enFlat = flatten(TRANSLATIONS.en);
    const viFlat = flatten(TRANSLATIONS.vi);
    expect(Object.keys(enFlat).sort()).toEqual(Object.keys(viFlat).sort());
    expect(Object.keys(enFlat).length).toBeGreaterThan(150);
    for (const [k, v] of Object.entries(enFlat)) {
      expect(v.trim().length, `Empty EN key ${k}`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(viFlat)) {
      expect(v.trim().length, `Empty VI key ${k}`).toBeGreaterThan(0);
    }
  });
});
