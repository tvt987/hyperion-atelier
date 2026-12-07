import { describe, expect, it } from "vitest";
import { PROJECT_DOCS, parseMarkdownBlocks } from "../ProjectDocsDrawer";

const EMOJI_AND_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\p{Extended_Pictographic}]/u;
const FORBIDDEN_HTML_REGEX = /<\s*(script|iframe|object|embed)\b|javascript:|on(error|load|click)\s*=|dangerouslySetInnerHTML|\binnerHTML\b/i;

describe("Wave 18 Standalone Markdown Dossier & Pure-JSX Parser (Echo Sonar v4.0)", () => {
  it("loads all 4 separate standalone markdown documents non-empty with distinct content", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    const seenContent = new Set<string>();
    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(3000);
      expect(seenContent.has(doc.content)).toBe(false);
      seenContent.add(doc.content);
    }
  });

  it("grounds every standalone document in factual Echo Sonar v4.0 architecture and physics", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    // 01 Project Overview
    expect(overview.content).toContain("Mackenzie (1981)");
    expect(overview.content).toContain("SOFAR");
    expect(overview.content).toContain("HUGIN-6000");
    expect(overview.content).toContain("Benthic Acoustic Lander");
    expect(overview.content).toContain("Giant Squid");
    expect(overview.content).toContain("Manta");
    expect(overview.content).toContain("Thorp (1967)");
    expect(overview.content).not.toContain("Bathysphere");

    // 02 User Guide
    expect(guide.content).toContain("SUB_DIVE");
    expect(guide.content).toContain("MULTIBEAM_PING");
    expect(guide.content).toContain("BIO_CONTACT");
    expect(guide.content).toContain("SEABED_LOCK");
    expect(guide.content).toContain("TRENCH");
    expect(guide.content).toContain("AUV_CHASE");
    expect(guide.content).toContain("tvt:pause-bg-webgl");

    // 03 Tech Stack & Architecture
    expect(arch.content).toContain("React");
    expect(arch.content).toContain("Three.js");
    expect(arch.content).toContain("FastAPI");
    expect(arch.content).toContain("BathymetrySonarGLSL");
    expect(arch.content).toContain("HydrothermalPlumeGLSL");
    expect(arch.content).toContain("StudioStageRuntime");
    expect(arch.content).toContain("Content-Security-Policy");
    expect(arch.content).toContain("PointLight");

    // 04 Engineering Skills Matrix
    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("RK4");
    expect(skills.content).toContain("ObsidianLabPMREM");
    expect(skills.content).toContain("InstancedMesh");
    expect(skills.content).toContain("Vitest");
  });

  it("enforces zero Unicode emojis, zero dingbats, and zero HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      expect(EMOJI_AND_DINGBAT_REGEX.test(doc.content), `Emoji/dingbat in ${doc.filename}`).toBe(
        false
      );
      expect(EMOJI_AND_DINGBAT_REGEX.test(doc.tabVi)).toBe(false);
      expect(EMOJI_AND_DINGBAT_REGEX.test(doc.tabEn)).toBe(false);
      expect(FORBIDDEN_HTML_REGEX.test(doc.content), `HTML sink in ${doc.filename}`).toBe(false);
    }
  });

  it("parses headings, tables, code blocks, lists, and UTF-8 BOM cleanly via pure JSX AST", () => {
    for (const doc of PROJECT_DOCS) {
      const parsed = parseMarkdownBlocks(doc.content);
      expect(parsed.headings.length).toBeGreaterThanOrEqual(4);
      expect(parsed.headings[0].level).toBe(1);
      expect(parsed.blocks.some((b) => b.type === "table")).toBe(true);
      expect(parsed.blocks.some((b) => b.type === "ul" || b.type === "ol")).toBe(true);
    }

    // Verify leading UTF-8 BOM is stripped cleanly so heading 1 still parses
    const bomSample = "\uFEFF# Heading One\n\n> Quote line\n\n```ts\nconst x = 1;\n```";
    const parsedBom = parseMarkdownBlocks(bomSample);
    expect(parsedBom.headings).toEqual([{ id: "docs-sec-1", level: 1, text: "Heading One" }]);
    expect(parsedBom.blocks.some((b) => b.type === "blockquote")).toBe(true);
    expect(parsedBom.blocks.some((b) => b.type === "code")).toBe(true);
  });
});
