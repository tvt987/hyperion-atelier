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

describe("Bilingual EN / VI Completeness & Zero-Emoji Discipline", () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const viKeys = Object.keys(TRANSLATIONS.vi).sort();

  it("has 100% identical key coverage across EN and VI dictionaries", () => {
    expect(viKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThanOrEqual(85);
  });

  it("has non-empty strings for every EN and VI key", () => {
    for (const key of enKeys) {
      expect(TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.vi[key as keyof typeof TRANSLATIONS.vi].trim().length).toBeGreaterThan(0);
    }
  });

  it("translates all 4 tab titles distinctively into Vietnamese", () => {
    expect(TRANSLATIONS.en.tab01).toContain("01");
    expect(TRANSLATIONS.en.tab02).toContain("02");
    expect(TRANSLATIONS.en.tab03).toContain("03");
    expect(TRANSLATIONS.en.tab04).toContain("04");
    expect(TRANSLATIONS.vi.tab01).not.toBe(TRANSLATIONS.en.tab01);
    expect(TRANSLATIONS.vi.tab02).not.toBe(TRANSLATIONS.en.tab02);
    expect(TRANSLATIONS.vi.tab03).not.toBe(TRANSLATIONS.en.tab03);
    expect(TRANSLATIONS.vi.tab04).not.toBe(TRANSLATIONS.en.tab04);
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

describe("OWASP Security, CSP, Zero-SAST, Code-Splitting & Topographic Design Guards", () => {
  const indexHtml = readFileSync(join(WEB_ROOT, "index.html"), "utf-8");
  const appTsx = readFileSync(join(SRC_ROOT, "App.tsx"), "utf-8");
  const sceneTsx = readFileSync(join(SRC_ROOT, "components", "TerrainScene3D.tsx"), "utf-8");
  const css = readFileSync(join(SRC_ROOT, "styles", "terrain-dark.css"), "utf-8");
  const viteConfig = readFileSync(join(WEB_ROOT, "vite.config.ts"), "utf-8");

  it("enforces strict OWASP Content-Security-Policy meta tag in index.html", () => {
    expect(indexHtml).toContain('http-equiv="Content-Security-Policy"');
    expect(indexHtml).toContain("default-src 'self'");
    expect(indexHtml).toContain("script-src 'self'");
    expect(indexHtml).toContain("object-src 'none'");
  });

  it("forbids unsafe-eval and unsafe-inline in index.html CSP", () => {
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

  it("uses zero inline style attributes across JSX components for CSP hygiene", () => {
    const files = collectSourceFiles(SRC_ROOT).filter((f) => f.endsWith(".tsx"));
    for (const f of files) {
      const content = readFileSync(f, "utf-8");
      expect(content.includes("style={{"), `Inline JSX style found in ${f}`).toBe(false);
    }
  });

  it("uses safe replaceChildren() and clean SVG fallback in TerrainScene3D", () => {
    expect(sceneTsx).toContain("replaceChildren(");
    expect(sceneTsx).toContain("TopographicSvgFallback");
    expect(sceneTsx).toContain("OrbitControls");
    expect(sceneTsx).toContain("OVERVIEW");
    expect(sceneTsx).toContain("RIDGE");
    expect(sceneTsx).toContain("THERMAL");
  });

  it("implements React.lazy and Suspense code splitting in App.tsx", () => {
    expect(appTsx).toContain("lazy(");
    expect(appTsx).toContain("<Suspense");
  });

  it("splits vendor-three and vendor-react via manualChunks in vite.config.ts", () => {
    expect(viteConfig).toContain("manualChunks");
    expect(viteConfig).toContain("vendor-three");
    expect(viteConfig).toContain("vendor-react");
    expect(viteConfig).toContain('base: "/pyro-wildfire-twin/"');
  });

  it("implements all Topographic Terrain Dark palette tokens in CSS", () => {
    const lower = css.toLowerCase();
    expect(lower).toContain("#0e1114");
    expect(lower).toContain("#161b22");
    expect(lower).toContain("#f97316");
    expect(lower).toContain("#fbbf24");
    expect(lower).toContain("#38bdf8");
    expect(lower).toContain("#22c55e");
  });

  it("enforces horizontal overflow guard and mobile responsive breakpoints in CSS", () => {
    expect(css).toContain("overflow-x: clip");
    expect(css).toContain("@media (max-width: 720px)");
    expect(css).toContain("@media (max-width: 440px)");
  });

  it("keeps GitHub Pages workflow free of deprecated enablement flag", () => {
    const workflow = readFileSync(
      resolve(WEB_ROOT, "../.github/workflows/ci-and-deploy.yml"),
      "utf-8",
    );
    expect(workflow).toContain("actions/configure-pages@v5");
    expect(workflow).not.toContain("enablement:");
  });
});
