import { describe, expect, it } from "vitest";
import {
  PROJECT_DOCS_CATALOG,
  extractDocHeadings,
  slugifyHeading,
} from "../../docs/docsCatalog";
import { parseMarkdownBlocks, renderInlineMarkdown } from "../ProjectDocsDrawer";

const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_PATTERNS = [
  /<script\b/i,
  /<iframe\b/i,
  /<object\b/i,
  /<embed\b/i,
  /javascript:/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /dangerouslySetInnerHTML/,
];

describe("Wave 18 Standalone Project Documentation Dossier (forge-k8s-scheduler)", () => {
  it("loads all 4 standalone markdown documents non-empty with sequential tab indices", () => {
    expect(PROJECT_DOCS_CATALOG).toHaveLength(4);
    expect(PROJECT_DOCS_CATALOG.map((d) => d.filename)).toEqual([
      "01-project-overview.md",
      "02-user-guide.md",
      "03-tech-architecture.md",
      "04-engineering-skills.md",
    ]);

    PROJECT_DOCS_CATALOG.forEach((doc, idx) => {
      expect(doc.index).toBe(idx);
      expect(doc.markdown.trim().length).toBeGreaterThan(4000);
      expect(doc.tabLabelVi.length).toBeGreaterThan(3);
      expect(doc.tabLabelEn.length).toBeGreaterThan(3);
    });
  });

  it("grounds every document in factual forge-k8s-scheduler architecture and bilingual sections", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS_CATALOG;

    // 01 Project Overview
    expect(overview.markdown).toContain("Tổng Quan Dự Án");
    expect(overview.markdown).toContain("Project Overview");
    expect(overview.markdown).toContain("H100");
    expect(overview.markdown).toContain("B200");
    expect(overview.markdown).toContain("Karpenter");
    expect(overview.markdown).toContain("PodDisruptionBudget");
    expect(overview.markdown).toContain("Autonomous AGV GPU-Sled Shuttle");
    expect(overview.markdown).not.toContain("Platform SRE Cluster Commander");

    // 02 User Guide
    expect(guide.markdown).toContain("Hướng Dẫn Sử Dụng");
    expect(guide.markdown).toContain("User Guide");
    expect(guide.markdown).toContain("01 Pod Intake");
    expect(guide.markdown).toContain("02 Bin-Pack Crane");
    expect(guide.markdown).toContain("03 Node Evict");
    expect(guide.markdown).toContain("04 Optimal Pack");
    expect(guide.markdown).toContain("Ctrl");

    // 03 Tech Architecture
    expect(arch.markdown).toContain("Công Nghệ Bên Trong");
    expect(arch.markdown).toContain("Tech Stack");
    expect(arch.markdown).toContain(".NET 10");
    expect(arch.markdown).toContain("React ^19.0.0");
    expect(arch.markdown).toContain("Three.js ^0.170.0");
    expect(arch.markdown).toContain("SwiftShader");
    expect(arch.markdown).toContain("0 PointLights");
    expect(arch.markdown).toContain("Content-Security-Policy");
    expect(arch.markdown).toContain("tvt:pause-bg-webgl");

    // 04 Engineering Skills
    expect(skills.markdown).toContain("Kỹ Năng Kỹ Thuật");
    expect(skills.markdown).toContain("Engineering Skills Matrix");
    expect(skills.markdown).toContain("golden_vectors.json");
    expect(skills.markdown).toContain("xUnit");
    expect(skills.markdown).toContain("Vitest");
  });

  it("extracts structured H2 sections for Quick Section Jump and normalizes Vietnamese slugs", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const h2s = extractDocHeadings(doc.markdown).filter((h) => h.level === 2);
      expect(h2s.length).toBeGreaterThanOrEqual(5);
      const uniqueIds = new Set(h2s.map((h) => h.id));
      expect(uniqueIds.size).toBe(h2s.length);
      for (const h of h2s) {
        expect(h.id).toMatch(/^doc-sec-\d+-[a-z0-9-]+$/);
      }
    }

    expect(slugifyHeading("1. Tổng Quan Dự Án / Overview", 1)).toBe(
      "doc-sec-1-1-tong-quan-du-an-overview"
    );
  });

  it("contains zero forbidden UI emojis, dingbats, or raw HTML/script injection patterns", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const fullBlob = `${doc.tabLabelVi}\n${doc.tabLabelEn}\n${doc.titleVi}\n${doc.titleEn}\n${doc.markdown}`;
      expect(fullBlob).not.toMatch(FORBIDDEN_EMOJI_RE);
      for (const pattern of FORBIDDEN_HTML_INJECTION_PATTERNS) {
        expect(doc.markdown).not.toMatch(pattern);
      }
    }
  });

  it("parses and renders all blocks and nested inline tokens across all 4 docs without hanging", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const blocks = parseMarkdownBlocks(doc.markdown);
      expect(blocks.length).toBeGreaterThan(10);
      for (let i = 0; i < blocks.length; i++) {
        const blk = blocks[i];
        if (blk.type === "paragraph" || blk.type === "heading") {
          expect(renderInlineMarkdown(blk.text, `${doc.id}-${i}`).length).toBeGreaterThan(0);
        } else if (blk.type === "ul" || blk.type === "ol") {
          for (const item of blk.items) {
            expect(renderInlineMarkdown(item, `${doc.id}-li`).length).toBeGreaterThan(0);
          }
        } else if (blk.type === "table") {
          for (const row of blk.rows) {
            for (const cell of row) {
              expect(renderInlineMarkdown(cell, `${doc.id}-td`).length).toBeGreaterThanOrEqual(0);
            }
          }
        }
      }
    }

    // Explicit regression guard for recursive bold-with-inline-code tokens
    const nested = renderInlineMarkdown(
      "**Phân Mảnh GPU Do `LeastAllocated`:** chi phí `-$440.88/hr`",
      "nested-guard"
    );
    expect(nested.length).toBeGreaterThan(1);
  });
});
