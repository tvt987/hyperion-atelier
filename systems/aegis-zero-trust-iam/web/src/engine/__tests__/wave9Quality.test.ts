import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const REPO_ROOT = resolve(WEB_ROOT, "..");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf-8");
const readRepo = (rel: string) => readFileSync(resolve(REPO_ROOT, rel), "utf-8");

describe("Wave 9 VIP Pro Ultra & 60 FPS Smoothness Regressions (aegis-zero-trust-iam)", () => {
  it("enforces visibilitychange + IntersectionObserver rAF pause/resume with clamped dt and exponential lerp", () => {
    const sceneSrc = readWeb("src/components/IdentityGraph3D.tsx");
    expect(sceneSrc).toContain("visibilitychange");
    expect(sceneSrc).toContain("document.hidden");
    expect(sceneSrc).toContain("IntersectionObserver");
    expect(sceneSrc).toMatch(/threshold:\s*0\.05/);
    expect(sceneSrc).toMatch(/Math\.min\([^)]*0\.05\)/);
    expect(sceneSrc).toMatch(/1\s*-\s*Math\.exp\(-[\d.]+\s*\*\s*dt\)/);
    expect(sceneSrc).toMatch(/devicePixelRatio[^)]*2/);
    expect(sceneSrc).toMatch(/scene\.traverse\s*\(/);
    expect(sceneSrc).toContain("replaceChildren");
  });

  it("includes throttled 500ms DOM-ref Live FPS telemetry pill and SVG fallback", () => {
    const sceneSrc = readWeb("src/components/IdentityGraph3D.tsx");
    expect(sceneSrc).toContain("fpsPillRef");
    expect(sceneSrc).toMatch(/windowMs\s*>=\s*500/);
    expect(sceneSrc).toContain("webgl-fallback");
  });

  it("supports prefers-reduced-motion in CSS and JS plus smooth GPU compositing properties", () => {
    const css = readWeb("src/styles.css");
    const sceneSrc = readWeb("src/components/IdentityGraph3D.tsx");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(sceneSrc).toContain("prefers-reduced-motion: reduce");
  });

  it("exposes VIP Pro Studio keyboard shortcuts (1-4, Space, R, L, ?, Esc) ignoring form inputs", () => {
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

  it("preserves strict OWASP CSP, Vite base path, zero SAST, and zero UI emojis or dingbats", () => {
    const html = readWeb("index.html");
    const viteCfg = readWeb("vite.config.ts");
    const appSrc = readWeb("src/App.tsx");
    const sceneSrc = readWeb("src/components/IdentityGraph3D.tsx");
    const rebacSrc = readWeb("src/components/ZanzibarRebacTab.tsx");
    const breachSrc = readWeb("src/components/BreachBlastRadiusTab.tsx");
    const exportSrc = readWeb("src/components/PolicyExportTab.tsx");
    const chartsSrc = readWeb("src/components/IdentityChartsSvg.tsx");
    const emojiOrDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(viteCfg).toContain('base: "/aegis-zero-trust-iam/"');

    for (const blob of [
      html,
      appSrc,
      sceneSrc,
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

  it("provides full EN and VI bilingual translation parity", () => {
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(Object.keys(TRANSLATIONS.vi).sort());
    expect(Object.keys(TRANSLATIONS.en.tabs).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.tabs).sort()
    );
    expect(Object.keys(TRANSLATIONS.en.scene).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.scene).sort()
    );
  });

  it("ships Swiss Vault Alabaster Daylight design tokens", () => {
    const css = readWeb("src/styles.css").toLowerCase();
    expect(css).toContain("#f8f9fb");
    expect(css).toContain("#1e3a8a");
    expect(css).toContain("#047857");
    expect(css).toContain("#0d9488");
    expect(css).toContain("#dc2626");
  });

  it("ships OpenAPI 3.1.0, Docker Compose, and both architectural ADRs", () => {
    const openapi = readRepo("openapi/openapi.yaml");
    const compose = readRepo("docker-compose.yml");
    const adr1 = readRepo("docs/ADR-001-Zanzibar-ReBAC-Tuple-Graph-Evaluation.md");
    const adr2 = readRepo("docs/ADR-002-SPIFFE-mTLS-And-Blast-Radius-Containment.md");

    expect(openapi).toContain("openapi: 3.1.0");
    expect(openapi).toContain("/api/v1/check-rebac:");
    expect(openapi).toContain("/api/v1/simulate-breach:");
    expect(openapi).toContain("/api/v1/svid-rotation:");
    expect(openapi).toContain("/api/v1/export-policy:");
    expect(compose).toContain("iam-policy-dotnet:");
    expect(adr1).toContain("Zanzibar");
    expect(adr2).toContain("SPIFFE");
  });
});
