import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../translations";

const WEB_ROOT = resolve(__dirname, "../../..");
const SRC_ROOT = resolve(__dirname, "../..");

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "__tests__") continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css|html)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("Bilingual EN / VI Completeness, Concise Labels & Zero-Emoji Discipline", () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const viKeys = Object.keys(TRANSLATIONS.vi).sort();

  it("has 100% identical key coverage across EN and VI dictionaries", () => {
    expect(viKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThanOrEqual(115);
  });

  it("has non-empty strings for every EN and VI key", () => {
    for (const key of enKeys) {
      expect(TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.vi[key as keyof typeof TRANSLATIONS.vi].trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps Vietnamese masthead/drawer tab labels concise to guarantee zero truncation", () => {
    const tabKeys: (keyof typeof TRANSLATIONS.vi)[] = [
      "drawerPhysics",
      "drawerTankers",
      "drawerFuels",
      "drawerExport",
      "overlayVisual",
      "overlayFlir",
      "overlayByram",
      "overlaySpotting",
      "camHero",
      "camTanker",
      "camRidge",
      "camFlir",
    ];
    for (const k of tabKeys) {
      expect(TRANSLATIONS.vi[k].length, `VI label too long for ${k}`).toBeLessThanOrEqual(14);
    }
    expect(TRANSLATIONS.vi.drawerPhysics).not.toBe(TRANSLATIONS.en.drawerPhysics);
    expect(TRANSLATIONS.vi.drawerTankers).not.toBe(TRANSLATIONS.en.drawerTankers);
  });

  it("contains ZERO Unicode emojis across all EN & VI translations", () => {
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const locale of ["en", "vi"] as const) {
      for (const [k, v] of Object.entries(TRANSLATIONS[locale])) {
        expect(emojiRe.test(v), `Emoji found in ${locale}.${k}`).toBe(false);
      }
    }
  });

  it("contains ZERO Unicode emojis across all frontend source files and index.html", () => {
    const emojiRe = /\p{Extended_Pictographic}/u;
    const files = [...collectSourceFiles(SRC_ROOT), join(WEB_ROOT, "index.html")];
    for (const f of files) {
      const text = readFileSync(f, "utf-8");
      expect(emojiRe.test(text), `Emoji detected in ${f}`).toBe(false);
    }
  });
});

describe("Wave 11 OWASP Security, Strict CSP, Zero-SAST & Persistent GIS Architecture Guards", () => {
  const indexHtml = readFileSync(join(WEB_ROOT, "index.html"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const engineTs = readFileSync(join(SRC_ROOT, "engines", "sierraCanyonEngine.ts"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "terrain-dark.css"), "utf-8");
  const viteConfig = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");

  it("enforces strict OWASP Content-Security-Policy meta tag in index.html without localhost leaks", () => {
    expect(indexHtml).toContain('http-equiv="Content-Security-Policy"');
    expect(indexHtml).toContain("default-src 'self'");
    expect(indexHtml).toContain("script-src 'self'");
    expect(indexHtml).toContain("connect-src 'self'");
    expect(indexHtml).toContain("object-src 'none'");
    expect(indexHtml).not.toContain("unsafe-eval");
    expect(indexHtml).not.toContain("unsafe-inline");
  });

  it("has ZERO SAST dangerous DOM or eval sinks across all src files", () => {
    const files = collectSourceFiles(SRC_ROOT);
    const forbidden = [
      "innerHTML",
      "outerHTML",
      "dangerouslySetInnerHTML",
      "document.write",
      "eval(",
      "new Function(",
    ];
    for (const f of files) {
      const content = readFileSync(f, "utf-8");
      for (const sink of forbidden) {
        expect(content.includes(sink), `Forbidden SAST sink ${sink} in ${f}`).toBe(false);
      }
    }
  });

  it("uses zero inline style attributes across JSX components for strict CSP hygiene", () => {
    const files = collectSourceFiles(SRC_ROOT).filter((f) => f.endsWith(".tsx"));
    for (const f of files) {
      const content = readFileSync(f, "utf-8");
      expect(content.includes("style={{"), `Inline JSX style found in ${f}`).toBe(false);
    }
  });

  it("retires Wave 8 4-tab unmounting shell and implements persistent 3D GIS Theater with 4 custom shaders", () => {
    expect(appTsx).toContain("CanyonTheater3D");
    expect(appTsx).toContain("IncidentDrawer");
    expect(appTsx).toContain("lazy(");
    expect(appTsx).toContain("<Suspense");
    expect(engineTs).toContain("SkyDiurnalPMREM");
    expect(engineTs).toContain("StudioStageRuntime");
    expect(engineTs).toContain("createTerrainSplatFogMaterial");
    expect(engineTs).toContain("createWildfireFrontMaterial");
    expect(engineTs).toContain("createAtmosphericSkyMaterial");
    expect(engineTs).toContain("createVolumetricFieldMaterial");
    expect(engineTs).toContain("InstancedMesh");
    expect(engineTs).not.toContain("PointLight");
  });

  it("splits react, three, graphics-aaa and workbench-deep via manualChunks in vite.config.ts", () => {
    expect(viteConfig).toContain("manualChunks");
    expect(viteConfig).toContain('"three"');
    expect(viteConfig).toContain('"react"');
    expect(viteConfig).toContain('"graphics-aaa"');
    expect(viteConfig).toContain('"workbench-deep"');
    expect(viteConfig).toContain('base: "/pyro-wildfire-twin/"');
  });

  it("implements Topographic Dark palette tokens, horizontal overflow guard and mobile breakpoints in CSS", () => {
    const lower = css.toLowerCase();
    expect(lower).toContain("#0e1114");
    expect(lower).toContain("#161b22");
    expect(lower).toContain("#f97316");
    expect(lower).toContain("#fbbf24");
    expect(lower).toContain("#38bdf8");
    expect(lower).toContain("#22c55e");
    expect(css).toContain("overflow-x: clip");
    expect(css).toContain("@media (max-width: 720px)");
    expect(css).toContain("@media (max-width: 440px)");
    expect(css).toContain("@media print");
  });
});
