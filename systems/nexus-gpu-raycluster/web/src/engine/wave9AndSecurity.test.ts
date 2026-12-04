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
  "src/components/AllReduceLabTab.tsx",
  "src/components/ParallelismEttrTab.tsx",
  "src/components/NcclExportTab.tsx",
  "src/engine/fabricEngine.ts",
  "src/i18n/translations.ts",
  "src/styles/cryoCopper.css",
];

describe("Wave 9 VIP Pro Ultra, 60 FPS Smoothness & OWASP Security Regressions", () => {
  it("uses silky exponential camera lerp without hard literal camera.position.set snaps", () => {
    const vpSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    const literalCamSets = vpSrc.match(/camera\.position\.set\s*\(\s*[-+]?\d+(?:\.\d+)?\s*,/g) ?? [];
    expect(literalCamSets).toHaveLength(0);
    expect(vpSrc).toMatch(/1\s*-\s*Math\.exp\(-[\d.]+\s*\*\s*dt\)/);
    expect(vpSrc).toContain("camera.position.lerp(");
    expect(vpSrc).toContain("controls.target.lerp(");
    expect(vpSrc).toContain("enableDamping = true");
  });

  it("implements SUPERPOD, NVSWITCH, and RING-FLOW camera presets", () => {
    const vpSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    expect(vpSrc).toContain("SUPERPOD");
    expect(vpSrc).toContain("NVSWITCH");
    expect(vpSrc).toContain("RING-FLOW");
  });

  it("pauses rAF on visibilitychange and IntersectionObserver(0.05) with clamped dt and full traverse dispose", () => {
    const vpSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    expect(vpSrc).toContain("visibilitychange");
    expect(vpSrc).toContain("document.hidden");
    expect(vpSrc).toContain("IntersectionObserver");
    expect(vpSrc).toMatch(/threshold:\s*0\.05/);
    expect(vpSrc).toMatch(/Math\.min\([^)]*0\.05\)/);
    expect(vpSrc).toMatch(/devicePixelRatio[^)]*2/);
    expect(vpSrc).toMatch(/scene\.traverse\s*\(/);
    expect(vpSrc).toContain("renderer.renderLists.dispose()");
    expect(vpSrc).toContain("mount.replaceChildren(");
  });

  it("updates Live FPS / Frame-Time telemetry pill via throttled 500ms DOM ref", () => {
    const vpSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    expect(vpSrc).toContain("fpsRef");
    expect(vpSrc).toContain("now - fpsLastStamp >= 500");
    expect(vpSrc).toContain("fpsRef.current.textContent");
  });

  it("supports prefers-reduced-motion in CSS and JS plus GPU compositing rules", () => {
    const css = readWeb("src/styles/cryoCopper.css");
    const vpSrc = readWeb("src/components/SuperPodFabric3D.tsx");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(vpSrc).toContain("prefers-reduced-motion: reduce");
    expect(vpSrc).toContain("matchMedia");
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

  it("exposes VIP Studio keyboard shortcuts (1-4, Space, R, L, ?, Esc) guarded from form inputs", () => {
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

  it("lazy-loads tabs with React.lazy + Suspense and configures Vite base + manualChunks", () => {
    const appSrc = readWeb("src/App.tsx");
    const viteCfg = readWeb("vite.config.ts");
    expect(appSrc).toContain("lazy(() => import(");
    expect(appSrc).toContain("<Suspense");
    expect(viteCfg).toContain('base: "/nexus-gpu-raycluster/"');
    expect(viteCfg).toContain("manualChunks");
  });

  it("enforces strict OWASP CSP without unsafe-eval", () => {
    const html = readWeb("index.html");
    expect(html).toContain("Content-Security-Policy");
    expect(html.toLowerCase()).not.toContain("unsafe-eval");
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("base-uri 'self'");
  });

  it.each(SOURCE_FILES)("passes zero SAST, zero UI emojis, and zero dingbats in %s", (rel) => {
    const content = readWeb(rel);
    const emojiAndDingbatRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(content).not.toMatch(emojiAndDingbatRe);
    expect(content).not.toContain("dangerouslySetInnerHTML");
    expect(content).not.toMatch(/\beval\s*\(/);
    expect(content).not.toMatch(/new\s+Function\s*\(/);
    expect(content).not.toContain("innerHTML");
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
    expect(Object.keys(enFlat).length).toBeGreaterThan(100);
    for (const [k, v] of Object.entries(enFlat)) {
      expect(v.trim().length, `Empty EN key ${k}`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(viFlat)) {
      expect(v.trim().length, `Empty VI key ${k}`).toBeGreaterThan(0);
    }
  });
});
