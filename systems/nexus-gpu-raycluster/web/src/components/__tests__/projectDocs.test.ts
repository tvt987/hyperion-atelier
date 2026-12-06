import { describe, expect, it } from "vitest";
import {
  extractTocHeadings,
  parseInlineTokens,
  parseMarkdownBlocks,
  PROJECT_DOCS,
  sanitizeHref,
} from "../../docs/docsCatalog";

const EMOJI_AND_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_RE = /<\s*(script|iframe|object|embed|svg|style)\b|on[a-z]+\s*=|javascript:/i;

describe("Wave 18 Project Documentation Dossier & Pure JSX Markdown Engine", () => {
  it("loads all 4 standalone markdown docs non-empty with sequential tab metadata", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.index)).toEqual([0, 1, 2, 3]);
    expect(PROJECT_DOCS.map((d) => d.fileName)).toEqual([
      "01-project-overview.md",
      "02-user-guide.md",
      "03-tech-architecture.md",
      "04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.tabVi.trim().length).toBeGreaterThan(3);
      expect(doc.tabEn.trim().length).toBeGreaterThan(3);
      expect(doc.content.trim().length).toBeGreaterThan(3000);
    }
  });

  it("enforces zero UI emojis, zero dingbats, and zero HTML injection payloads across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      expect(doc.content, `Emoji/dingbat in ${doc.fileName}`).not.toMatch(EMOJI_AND_DINGBAT_RE);
      expect(doc.content, `Forbidden HTML tag in ${doc.fileName}`).not.toMatch(FORBIDDEN_HTML_RE);
    }
  });

  it("grounds every standalone dossier in real nexus-gpu-raycluster codebase entities", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    expect(overview.content).toContain("NVL72 SuperPOD");
    expect(overview.content).toContain("superpodActivityDirector.ts");
    expect(overview.content).toContain("Young-Daly");

    expect(guide.content).toContain("01 Tensor Train");
    expect(guide.content).toContain("03 Hot-Spare Swap");
    expect(guide.content).toContain("BLADE-MACRO");
    expect(guide.content).toContain("R2-B11");

    expect(arch.content).toContain("React ^19.0.0");
    expect(arch.content).toContain("Three.js ^0.170.0");
    expect(arch.content).toContain(".NET 10");
    expect(arch.content).toContain("StudioStageRuntime");
    expect(arch.content).toContain("tvt:pause-bg-webgl");
    expect(arch.content).toContain("SuperPodCoolantFloorGLSL");

    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("sanitizeClusterName");
    expect(skills.content).toContain("wave9AndSecurity.test.ts");
  });

  it("parses headings, tables, lists, blockquotes, and code blocks cleanly for every doc", () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.content);
      const toc = extractTocHeadings(blocks);

      expect(blocks.some((b) => b.type === "heading" && b.level === 1)).toBe(true);
      expect(toc.length, `Expected >= 4 H2 TOC sections in ${doc.fileName}`).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
      expect(blocks.some((b) => b.type === "ul" || b.type === "ol")).toBe(true);
    }

    const archBlocks = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(archBlocks.some((b) => b.type === "code")).toBe(true);
  });

  it("parses inline formatting tokens and strictly sanitizes hyperlinks against XSS schemes", () => {
    const tokens = parseInlineTokens(
      "Use **NVLink 5.0** with `NCCL_ALGO=Tree`, *zero* lag, [Docs](https://tvt987.github.io/nexus-gpu-raycluster/) and [Bad](javascript:alert(1))."
    );

    expect(tokens).toContainEqual({ kind: "strong", value: "NVLink 5.0" });
    expect(tokens).toContainEqual({ kind: "code", value: "NCCL_ALGO=Tree" });
    expect(tokens).toContainEqual({ kind: "em", value: "zero" });
    expect(tokens).toContainEqual({
      kind: "link",
      label: "Docs",
      href: "https://tvt987.github.io/nexus-gpu-raycluster/",
    });
    expect(tokens).toContainEqual({ kind: "text", value: "Bad" });
    expect(tokens.some((t) => t.kind === "link" && t.href.includes("javascript"))).toBe(false);

    expect(sanitizeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(sanitizeHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeHref("data:text/html,<script>alert(1)</script>")).toBeNull();
  });
});
