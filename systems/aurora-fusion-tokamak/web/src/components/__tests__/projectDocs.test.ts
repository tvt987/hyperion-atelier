import { describe, expect, it } from "vitest";
import {
  PROJECT_DOCS,
  extractMarkdownSections,
  parseMarkdownBlocks,
} from "../ProjectDocsDrawer";

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_RE = /<\s*(script|iframe|object|embed)\b|javascript:|on(error|load|click)\s*=/i;

describe("Wave 18 Standalone Project Documentation Dossier & Pure-JSX Markdown Parser", () => {
  it("loads all 4 standalone markdown files via Vite ?raw with distinct paths and substantial content", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.code)).toEqual(["01", "02", "03", "04"]);
    expect(PROJECT_DOCS.map((d) => d.filePath)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(3000);
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);
      expect(doc.titleVi.length).toBeGreaterThan(8);
      expect(doc.titleEn.length).toBeGreaterThan(8);
    }
  });

  it("grounds every standalone document in factual aurora-fusion-tokamak architecture & physics", () => {
    const [overview, guide, tech, skills] = PROJECT_DOCS;

    // 01 Overview
    expect(overview.content).toContain("Bosch-Hale");
    expect(overview.content).toContain("IPB98(y,2)");
    expect(overview.content).toContain("LivingTokamakActorsRig");
    expect(overview.content).toContain("ITER_Q10");
    expect(overview.content).toContain("SPARC_HF");

    // 02 User Guide (Wave 21A non-human ITER machinery choreography)
    expect(guide.content).toContain("01 RH Boom & Coils");
    expect(guide.content).toContain("02 Pellet & NBI");
    expect(guide.content).toContain("03 MGI & ELM Clamp");
    expect(guide.content).toContain("04 Ignition Q>10");
    expect(guide.content).toContain("DeepWorkbench");
    expect(guide.content).toContain("Ctrl");
    expect(overview.content).not.toMatch(/Physicist|Trưởng Phòng Vật Lý/i);
    expect(guide.content).not.toMatch(/Physicist|Trưởng phòng/i);

    // 03 Tech Architecture
    expect(tech.content).toContain("React ^19.0.0");
    expect(tech.content).toContain("Three.js ^0.170.0");
    expect(tech.content).toContain("FastAPI 0.115.6");
    expect(tech.content).toContain("TOKAMAK_MHD_WGSL");
    expect(tech.content).toContain("fenceSync");
    expect(tech.content).toContain("tvt:pause-bg-webgl");
    expect(tech.content).toContain("Content Security Policy");

    // 04 Engineering Skills
    expect(skills.content).toContain("SplitMix32");
    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("wgslContractValidator.ts");
    expect(skills.content).toContain("IMAS");
  });

  it("enforces zero UI emojis, zero dingbats, and zero HTML injection patterns across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      const metadataBlob = [
        doc.tabLabelVi,
        doc.tabLabelEn,
        doc.titleVi,
        doc.titleEn,
        doc.content,
      ].join("\n");
      expect(EMOJI_OR_DINGBAT_RE.test(metadataBlob), `Emoji/dingbat in ${doc.filePath}`).toBe(false);
      expect(
        FORBIDDEN_HTML_INJECTION_RE.test(doc.content),
        `Forbidden HTML/script pattern in ${doc.filePath}`,
      ).toBe(false);
    }
  });

  it("parses headings, tables, lists, blockquotes, and fenced code blocks into pure AST blocks", () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.content);
      const sections = extractMarkdownSections(blocks);

      expect(blocks.length).toBeGreaterThan(10);
      expect(blocks.some((b) => b.type === "heading" && b.level === 1)).toBe(true);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
      expect(blocks.some((b) => b.type === "list")).toBe(true);
      expect(blocks.some((b) => b.type === "blockquote")).toBe(true);
      expect(sections.length).toBeGreaterThanOrEqual(3);

      // Unique section anchor IDs for reliable Quick Section Jump
      const ids = new Set(sections.map((s) => s.id));
      expect(ids.size).toBe(sections.length);
    }

    // Verify fenced code block parsing specifically on 03-tech-architecture.md
    const techBlocks = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    const codeBlocks = techBlocks.filter((b) => b.type === "code");
    expect(codeBlocks.length).toBeGreaterThanOrEqual(2);
  });
});
