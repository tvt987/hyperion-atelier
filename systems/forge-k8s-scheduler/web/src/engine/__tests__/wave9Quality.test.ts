import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { UnifiedPerfClock } from "../../graphics/clientPerfTelemetryGuard";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");

describe("Wave 11 Field-Hardening (All 14 Rules) & Security Regressions (forge-k8s-scheduler)", () => {
  it("Rule 5: enforces base './', Windows path normalization, copy-spa-404, and deferred workbench-deep", () => {
    const viteCfg = readWeb("vite.config.ts");
    const appSrc = readWeb("src/App.tsx");
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain('id.split("\\\\").join("/")');
    expect(viteCfg).toContain("copy-spa-404");
    expect(viteCfg).toContain('"workbench-deep"');
    expect(viteCfg).toContain('"k8s-stage"');
    expect(appSrc).toContain("setWorkbenchReady(true)");
    expect(appSrc).toContain("200");
  });

  it("Rule 9 & 10: enforces preserveDrawingBuffer: false, shadowMap.autoUpdate, fenceSync, 0 PointLights, 0 clearcoat", () => {
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    const guardSrc = readWeb("src/graphics/clientPerfTelemetryGuard.ts");
    expect(sceneSrc).toContain("preserveDrawingBuffer: false");
    expect(sceneSrc).toContain("shadowMap.autoUpdate");
    expect(sceneSrc).toContain("WebGL2FencePacer");
    expect(guardSrc).toContain("fenceSync");
    expect(sceneSrc).not.toContain("PointLight");
    expect(sceneSrc).not.toContain("clearcoat");
    expect(sceneSrc).toContain("visibilitychange");
    expect(sceneSrc).toContain("IntersectionObserver");
    expect(sceneSrc).toMatch(/threshold:\s*0\.05/);
    expect(sceneSrc).toMatch(/Math\.min\(rawDt,\s*0\.05\)/);
  });

  it("Rule 11: enforces zero backdrop-blur, zero feGaussianBlur, and zero SMIL animate overlays", () => {
    const css = readWeb("src/styles.css");
    const appSrc = readWeb("src/App.tsx");
    const wbSrc = readWeb("src/components/WorkbenchDeep.tsx");
    for (const blob of [css, appSrc, wbSrc]) {
      expect(blob).not.toContain("backdrop-filter");
      expect(blob).not.toContain("backdrop-blur");
      expect(blob).not.toContain("feGaussianBlur");
      expect(blob).not.toContain("<animate");
    }
  });

  it("Rule 12: enforces Anti-Scroll-Trap (OrbitControls enableZoom=false, modifier wheel, overflow-x: clip, no body contain/smooth)", () => {
    const css = readWeb("src/styles.css");
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    expect(sceneSrc).toContain("controls.enableZoom = false");
    expect(sceneSrc).toContain("ev.ctrlKey || ev.metaKey || ev.altKey");
    expect(css).toContain("overflow-x: clip");
    expect(css).not.toMatch(/html\s*,\s*body\s*\{[^}]*overscroll-behavior:\s*contain/s);
    expect(css).not.toMatch(/html[^{]*\{[^}]*scroll-behavior:\s*smooth/s);
  });

  it("Rule 13: exports 5-ray frustum heroLineOfSightRatio and heroLineOfSightClear to __TVT_STAGE_METRICS__", () => {
    const guardSrc = readWeb("src/graphics/clientPerfTelemetryGuard.ts");
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    expect(guardSrc).toContain("evaluateHeroLineOfSight");
    expect(guardSrc).toContain("heroLineOfSightRatio");
    expect(guardSrc).toContain("heroLineOfSightClear");
    expect(guardSrc).toContain("__TVT_STAGE_METRICS__");
    expect(sceneSrc).toContain("tvtHeroTarget");
  });

  it("Rule 3 & 14: UnifiedPerfClock skips first 3 shader warmup frames and enforces mathematical FPS/ms consistency", () => {
    const clock = new UnifiedPerfClock(3, 0.25);
    // Warmup shader compile spikes (350ms) MUST be skipped
    clock.recordCpuRenderMs(350);
    clock.recordCpuRenderMs(290);
    clock.recordCpuRenderMs(180);
    const afterWarmup = clock.recordCpuRenderMs(2.6);
    expect(afterWarmup.displayedMs).toBeCloseTo(2.6, 1);
    expect(afterWarmup.displayedFps).toBe(60);
    expect(clock.formatPill("balanced-swiftshader", false)).toBe("60 FPS · 2.6ms | SW");

    // Slow frame case: intra-pill consistency strictly holds
    const slowClock = new UnifiedPerfClock(0, 1.0);
    const slow = slowClock.recordCpuRenderMs(33.3);
    expect(slow.displayedFps).toBeLessThanOrEqual(60);
    expect(slow.displayedFps).toBeLessThanOrEqual(Math.ceil(1000 / Math.max(0.1, slow.displayedMs)) + 2);
  });

  it("exposes Studio keyboard shortcuts (1-4, Space, R, L, ?) safely ignoring form inputs", () => {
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

  it("preserves strict OWASP CSP, zero external CDNs, zero SAST patterns, and zero UI emojis", () => {
    const html = readWeb("index.html");
    const appSrc = readWeb("src/App.tsx");
    const sceneSrc = readWeb("src/components/ClusterScene3D.tsx");
    const wbSrc = readWeb("src/components/WorkbenchDeep.tsx");
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("unpkg.com");

    for (const blob of [html, appSrc, sceneSrc, wbSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toContain(".innerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });

  it("uses ClinicalDaylightPMREM and >= 4 custom GLSL shaders in k8sShaders.ts", () => {
    const pmremSrc = readWeb("src/graphics/proceduralPmrem.ts");
    const shadersSrc = readWeb("src/graphics/k8sShaders.ts");
    expect(pmremSrc).toContain("class ClinicalDaylightPMREM");
    expect(shadersSrc).toContain("NvLinkFabricPulseGLSL");
    expect(shadersSrc).toContain("MigCartridgeGlassGLSL");
    expect(shadersSrc).toContain("TaintBarrierFieldGLSL");
    expect(shadersSrc).toContain("FragmentationHeatmapGLSL");
    expect(shadersSrc).toContain("DaylightSkylightDomeGLSL");
  });

  it("provides complete bilingual EN/VI translation keys with authentic Vietnamese diacritics", () => {
    expect(TRANSLATIONS.en.brandTitle).toBe("FORGE K8S SCHEDULER");
    expect(TRANSLATIONS.vi.brandSubtitle).toContain("ĐÓNG GÓI GPU");
    expect(Object.keys(TRANSLATIONS.en.controls)).toEqual(Object.keys(TRANSLATIONS.vi.controls));
    expect(Object.keys(TRANSLATIONS.en.workbench)).toEqual(Object.keys(TRANSLATIONS.vi.workbench));
  });
});
