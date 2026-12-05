import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const REPO_ROOT = resolve(WEB_ROOT, "..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");
const readRepo = (rel: string) => readFileSync(resolve(REPO_ROOT, rel), "utf-8");

describe("Wave 11 AAA & 12 Field-Hardening Regressions (aegis-zero-trust-iam)", () => {
  it("enforces StudioStageRuntime lifecycle, WebGL2 fenceSync, warmup skip & 60 FPS clamp", () => {
    const runtimeSrc = readWeb("src/graphics/studioStageRuntime.ts");
    expect(runtimeSrc).toContain("visibilitychange");
    expect(runtimeSrc).toContain("document.hidden");
    expect(runtimeSrc).toContain("IntersectionObserver");
    expect(runtimeSrc).toMatch(/threshold:\s*0\.05/);
    expect(runtimeSrc).toContain("preserveDrawingBuffer: false");
    expect(runtimeSrc).toContain("fenceSync");
    expect(runtimeSrc).toContain("SYNC_GPU_COMMANDS_COMPLETE");
    expect(runtimeSrc).toContain("shadowMap.autoUpdate");
    expect(runtimeSrc).toMatch(/this\.frameCounter\s*>=\s*2/);
    expect(runtimeSrc).toContain("Math.min(60");
    expect(runtimeSrc).toContain("setSize(width, height, false)");
    expect(runtimeSrc).toContain("replaceChildren");
  });

  it("batches monoliths into InstancedMesh, beams into LineSegments, and mounts 5 custom GLSL shaders", () => {
    const sceneSrc = readWeb("src/components/CitadelStage3D.tsx");
    const shaderSrc = readWeb("src/graphics/citadelShaders.ts");
    expect(sceneSrc).toContain("new THREE.InstancedMesh");
    expect(sceneSrc).toContain("new THREE.LineSegments");
    expect(sceneSrc).toContain("ClinicalDaylightPMREM");
    expect(sceneSrc).toContain("createAirlockGateShockwaveMaterial");
    expect(sceneSrc).toContain("createSvidTokenStreamMaterial");
    expect(sceneSrc).toContain("createSectionCutawayMaterial");
    expect(sceneSrc).toContain("createVolumetricFieldMaterial");
    expect(sceneSrc).toContain("createRotundaSkylightMaterial");
    expect(shaderSrc).toContain("AirlockGateShockwaveGLSL");
    expect(shaderSrc).toContain("SvidTokenStreamGLSL");
    expect(shaderSrc).toContain("RotundaSkylightDomeGLSL");
    expect(sceneSrc).toContain("fpsPillRef");
    expect(sceneSrc).toContain("webgl-fallback");
  });

  it("enforces Rule 12 Anti-Scroll-Trap on canvas (enableZoom=false, modifier-gated wheel)", () => {
    const sceneSrc = readWeb("src/components/CitadelStage3D.tsx");
    expect(sceneSrc).toContain("controls.enableZoom = false");
    expect(sceneSrc).toContain("e.ctrlKey || e.metaKey || e.altKey");
    expect(sceneSrc).toContain("prefers-reduced-motion: reduce");
  });

  it("enforces Rule 11 & Rule 12 in CSS (0 backdrop-blur, overflow-x: clip, no body overscroll-contain, no global smooth scroll)", () => {
    const css = readWeb("src/styles.css");
    expect(css).not.toMatch(/backdrop-filter\s*:/i);
    expect(css).toContain("overflow-x: clip");
    expect(css).not.toMatch(/html\s*,\s*body\s*\{[^}]*overscroll-behavior\s*:\s*contain/s);
    expect(css).not.toMatch(/html\s*\{[^}]*scroll-behavior\s*:\s*smooth/s);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media print");
    expect(css).toContain("content-visibility: auto");
  });

  it("preserves copy-spa-404 Vite plugin, base './', Windows manualChunks normalization & deferred workbench-deep", () => {
    const viteCfg = readWeb("vite.config.ts");
    const appSrc = readWeb("src/App.tsx");
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain("copy-spa-404");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain('split("\\\\").join("/")');
    expect(appSrc).toContain("workbenchMounted");
    expect(appSrc).toContain('lazy(() => import("./components/WorkbenchDeep"))');
  });

  it("exposes input-guarded keyboard shortcuts (1-4, Space, C, D, R, L, ?, Esc)", () => {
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

  it("enforces strict OWASP CSP, zero external CDNs, zero SAST hits, and zero UI emojis", () => {
    const html = readWeb("index.html");
    const appSrc = readWeb("src/App.tsx");
    const sceneSrc = readWeb("src/components/CitadelStage3D.tsx");
    const wbSrc = readWeb("src/components/WorkbenchDeep.tsx");
    const rebacSrc = readWeb("src/components/ZanzibarRebacTab.tsx");
    const breachSrc = readWeb("src/components/BreachBlastRadiusTab.tsx");
    const exportSrc = readWeb("src/components/PolicyExportTab.tsx");
    const chartsSrc = readWeb("src/components/IdentityChartsSvg.tsx");
    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(html.toLowerCase()).not.toContain("fonts.googleapis.com");

    for (const blob of [
      html,
      appSrc,
      sceneSrc,
      wbSrc,
      rebacSrc,
      breachSrc,
      exportSrc,
      chartsSrc,
      JSON.stringify(TRANSLATIONS),
    ]) {
      expect(blob).not.toMatch(emojiOrDingbatRe);
      expect(blob).not.toContain("dangerouslySetInnerHTML");
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
  });

  it("provides full EN and VI bilingual translation parity across all namespaces", () => {
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(Object.keys(TRANSLATIONS.vi).sort());
    expect(Object.keys(TRANSLATIONS.en.tabs).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.tabs).sort(),
    );
    expect(Object.keys(TRANSLATIONS.en.scene).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.scene).sort(),
    );
    expect(Object.keys(TRANSLATIONS.en.precedence).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.precedence).sort(),
    );
  });

  it("ships Swiss Alabaster, Honed Travertine & Brushed Brass Daylight #1 tokens", () => {
    const css = readWeb("src/styles.css").toLowerCase();
    expect(css).toContain("#f4f1ea");
    expect(css).toContain("#faf8f4");
    expect(css).toContain("#9a742c");
    expect(css).toContain("#1e3a8a");
    expect(css).toContain("#047857");
    expect(css).toContain("#0d9488");
    expect(css).toContain("#dc2626");
  });

  it("ships OpenAPI 3.1.0, Docker Compose, both ADRs, and tests/golden_vectors.json", () => {
    const openapi = readRepo("openapi/openapi.yaml");
    const compose = readRepo("docker-compose.yml");
    const adr1 = readRepo("docs/ADR-001-Zanzibar-ReBAC-Tuple-Graph-Evaluation.md");
    const adr2 = readRepo("docs/ADR-002-SPIFFE-mTLS-And-Blast-Radius-Containment.md");
    const golden = readRepo("tests/golden_vectors.json");

    expect(openapi).toContain("openapi: 3.1.0");
    expect(openapi).toContain("/api/v1/check-rebac:");
    expect(openapi).toContain("/api/v1/simulate-breach:");
    expect(openapi).toContain("/api/v1/svid-rotation:");
    expect(openapi).toContain("/api/v1/export-policy:");
    expect(openapi).toContain("/api/v1/evaluate-policy:");
    expect(openapi).toContain("/api/v1/verify-svid-chain:");
    expect(compose).toContain("iam-policy-dotnet:");
    expect(adr1).toContain("Zanzibar");
    expect(adr2).toContain("SPIFFE");
    expect(golden).toContain("rebac-06-hsm-quorum-non-inheritance-owner-admin");
    expect(golden).toContain("pol-01-explicit-deny-overrides-allow-and-rebac");
  });
});
