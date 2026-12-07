import { describe, expect, it } from "vitest";
import {
  PROJECT_DOCS,
  extractDocSections,
  slugifyHeading,
} from "../../docs/projectDocsData";

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const RAW_HTML_INJECTION_PATTERNS: readonly RegExp[] = [
  /<script\b/i,
  /<iframe\b/i,
  /<object\b/i,
  /<embed\b/i,
  /javascript\s*:/i,
  /\bon(?:click|error|load|mouseover)\s*=/i,
];

describe("Wave 18 Project Documentation Dossier (4 Standalone Markdown Files)", () => {
  it("loads all 4 standalone markdown files with sequential tab indices and expected filenames", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.tabIndex)).toEqual([0, 1, 2, 3]);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      "01-project-overview.md",
      "02-user-guide.md",
      "03-tech-architecture.md",
      "04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(3000);
      expect(doc.content.startsWith("# ")).toBe(true);
    }
  });

  it("grounds every doc in real cortex-neuro-bci codebase facts (bilingual VI/EN)", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    // 01 Overview
    expect(overview.content).toContain("Cortex Neuro BCI");
    expect(overview.content).toContain("golden_vectors.json");
    expect(overview.content).toContain("1024");
    expect(overview.content).toContain("BIDS v1.9.0");
    expect(overview.content).toContain("micro-thread-surgical-robot");

    // 02 User Guide
    expect(guide.content).toContain("MOTOR C3/C4");
    expect(guide.content).toContain("CUTAWAY");
    expect(guide.content).toContain("NeuroActivityDirector");
    expect(guide.content).toContain("01 Spike Listen");
    expect(guide.content).toContain("04 Closed-Loop");
    expect(guide.content).toContain("Space");

    // 03 Tech Architecture
    expect(arch.content).toContain("React 19.0.0");
    expect(arch.content).toContain("Three.js 0.170.0");
    expect(arch.content).toContain("FastAPI 0.115.6");
    expect(arch.content).toContain("CorticalTopographyGLSL");
    expect(arch.content).toContain("fenceSync");
    expect(arch.content).toContain("0 PointLight");
    expect(arch.content).toContain("tvt:pause-bg-webgl");
    expect(arch.content).toContain("default-src 'self'");

    // 04 Engineering Skills
    expect(skills.content).toContain("Solution Architect");
    expect(skills.content).toContain("Ramoser");
    expect(skills.content).toContain("ReFIT-Kalman");
    expect(skills.content).toContain("Quiroga MAD");
    expect(skills.content).toContain("DisposableRegistry");
    expect(skills.content).toContain("Playwright");
  });

  it("extracts unique Quick Section Jump H2 anchors for every document", () => {
    for (const doc of PROJECT_DOCS) {
      const sections = extractDocSections(doc.content);
      expect(sections.length).toBeGreaterThanOrEqual(4);
      const ids = new Set(sections.map((s) => s.id));
      expect(ids.size).toBe(sections.length);
      for (const sec of sections) {
        expect(sec.text.length).toBeGreaterThan(3);
      }
    }
    expect(slugifyHeading("1. Tổng Quan & ROI", 0)).toBe("doc-sec-0-1-tong-quan-roi");
  });

  it("contains zero forbidden Unicode emojis, dingbats, or HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        EMOJI_OR_DINGBAT_RE.test(doc.content),
        `Forbidden emoji/dingbat in ${doc.filename}`,
      ).toBe(false);
      for (const pattern of RAW_HTML_INJECTION_PATTERNS) {
        expect(
          pattern.test(doc.content),
          `Forbidden HTML injection pattern ${pattern} in ${doc.filename}`,
        ).toBe(false);
      }
    }
  });
});
