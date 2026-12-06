import { describe, expect, it } from "vitest";
import { parseMarkdownBlocks, PROJECT_DOCS } from "../ProjectDocsDrawer";

const EMOJI_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
const EMOJI_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_PATTERNS = [
  /<script\b/i,
  /<iframe\b/i,
  /<object\b/i,
  /<embed\b/i,
  /javascript:/i,
  /\bon(?:click|load|error|mouseover|focus)\s*=/i,
] as const;

describe("Wave 18 Project Documentation Dossier & Pure JSX Markdown Parser", () => {
  it("loads all 4 standalone bilingual markdown files non-empty with distinct filenames", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.fileName)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    const uniqueBodies = new Set<string>();
    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length, `${doc.fileName} is too short`).toBeGreaterThan(2500);
      expect(doc.tabLabelVi.trim().length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.trim().length).toBeGreaterThan(4);
      uniqueBodies.add(doc.content);
    }
    expect(uniqueBodies.size).toBe(4);
  });

  it("grounds every document in factual prism-color-cinema codebase details", () => {
    const [overview, guide, tech, skills] = PROJECT_DOCS;

    // 01 Project Overview
    expect(overview.content).toContain("ACES 2.0");
    expect(overview.content).toContain("Bradford");
    expect(overview.content).toContain("CIEDE2000");
    expect(overview.content).toContain("di-master-colorist");
    expect(overview.content).toContain("cie-gamut-probe-drone");
    expect(overview.content).toContain("dolby-aces-master-seal");

    // 02 User Guide
    expect(guide.content).toContain("DUAL_HERO");
    expect(guide.content).toContain("WALL_WIPE");
    expect(guide.content).toContain("GAMUT_MACRO");
    expect(guide.content).toContain("LUT_WARP");
    expect(guide.content).toContain("01 Log Ingest");
    expect(guide.content).toContain("04 Master Lock");
    expect(guide.content).toContain("33x33x33");

    // 03 Tech Architecture
    expect(tech.content).toContain("19.0.0");
    expect(tech.content).toContain("0.170.0");
    expect(tech.content).toContain("0.115.6");
    expect(tech.content).toContain("OpticalBrdfWipeGLSL");
    expect(tech.content).toContain("fenceSync");
    expect(tech.content).toContain("0 PointLights");
    expect(tech.content).toContain("Content Security Policy");

    // 04 Engineering Skills
    expect(skills.content).toContain("Solution Architect");
    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("2-Bone Arm IK");
    expect(skills.content).toContain("DisposableRegistry");
    expect(skills.content).toContain("Playwright");
  });

  it("contains zero UI emojis, zero dingbats, and zero HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      const texts = [doc.tabLabelVi, doc.tabLabelEn, doc.subtitleVi, doc.subtitleEn, doc.content];
      for (const sample of texts) {
        expect(EMOJI_PICTOGRAPHIC_RE.test(sample), `Pictographic symbol found in ${doc.fileName}`).toBe(false);
        expect(EMOJI_DINGBAT_RE.test(sample), `Emoji/dingbat found in ${doc.fileName}`).toBe(false);
      }
      for (const pattern of FORBIDDEN_HTML_INJECTION_PATTERNS) {
        expect(pattern.test(doc.content), `Forbidden HTML pattern ${pattern} in ${doc.fileName}`).toBe(false);
      }
    }
  });

  it("parses headings, tables, lists, code blocks, and section jump anchors cleanly across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      const { blocks, sections } = parseMarkdownBlocks(doc.content);
      expect(blocks.length).toBeGreaterThan(8);
      expect(sections.length).toBeGreaterThanOrEqual(3);
      expect(blocks.some((b) => b.type === "heading" && b.level === 1)).toBe(true);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
    }

    const techParsed = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(techParsed.blocks.some((b) => b.type === "code")).toBe(true);
    expect(techParsed.blocks.some((b) => b.type === "ol")).toBe(true);
  });
});
