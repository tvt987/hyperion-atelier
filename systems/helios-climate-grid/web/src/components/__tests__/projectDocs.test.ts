import { describe, expect, it } from "vitest";
import overviewDoc from "../../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../../docs/02-user-guide.md?raw";
import techArchDoc from "../../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../../docs/04-engineering-skills.md?raw";
import drawerSourceRaw from "../ProjectDocsDrawer.tsx?raw";
import {
  PROJECT_DOCS,
  extractDocHeadings,
  parseMarkdownBlocks,
  renderInlineMarkdown,
} from "../ProjectDocsDrawer";

const FORBIDDEN_EMOJI_OR_DINGBAT_RE = /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;
const FORBIDDEN_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed|style|img|svg|div|span)\b|javascript\s*:|on(error|load|click)\s*=/i;

describe("Wave 18 Standalone Documentation Dossier & Embedded Docs Reader", () => {
  it("loads all 4 standalone markdown docs non-empty with matching PROJECT_DOCS entries", () => {
    const rawDocs = [overviewDoc, userGuideDoc, techArchDoc, skillsDoc];
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(rawDocs).toHaveLength(4);

    PROJECT_DOCS.forEach((entry, idx) => {
      expect(entry.content).toBe(rawDocs[idx]);
      expect(entry.content.trim().length).toBeGreaterThan(5000);
      expect(entry.filename).toMatch(/^docs\/0[1-4]-[a-z-]+\.md$/);
      expect(entry.tabLabelVi.length).toBeGreaterThan(4);
      expect(entry.tabLabelEn.length).toBeGreaterThan(4);
    });
  });

  it("grounds every doc factually in real Helios Climate Grid architecture and physics", () => {
    expect(overviewDoc).toContain("Helios Climate Grid");
    expect(overviewDoc).toContain("139.88 MW");
    expect(overviewDoc).toContain("155.89 MW");
    expect(overviewDoc).toContain("+11.45%");
    expect(overviewDoc).toContain("Airbus H145");
    expect(overviewDoc).toContain("ClimateActivityDirector");

    expect(userGuideDoc).toContain("01 Heli Approach");
    expect(userGuideDoc).toContain("02 Helipad Touchdown");
    expect(userGuideDoc).toContain("03 Gale Feather");
    expect(userGuideDoc).toContain("04 100% Clean Dispatch");
    expect(userGuideDoc).toContain("ISS Horizon");
    expect(userGuideDoc).toContain("?replay=");

    expect(techArchDoc).toContain("React");
    expect(techArchDoc).toContain("Three.js");
    expect(techArchDoc).toContain("FastAPI");
    expect(techArchDoc).toContain("Pydantic");
    expect(techArchDoc).toContain("StudioStageRuntime");
    expect(techArchDoc).toContain("PointLight");
    expect(techArchDoc).toContain("Content Security Policy");
    expect(techArchDoc).toContain("golden_vectors.json");

    expect(skillsDoc).toContain("Solution Architect");
    expect(skillsDoc).toContain("Holland (1980)");
    expect(skillsDoc).toContain("Jensen Park (1983)");
    expect(skillsDoc).toContain("Katic (1986)");
    expect(skillsDoc).toContain("Betz");
    expect(skillsDoc).toContain("InstancedMesh");
    expect(skillsDoc).toContain("DisposableRegistry");
  });

  it("parses headings, tables, lists, and code blocks cleanly via pure JSX block parser", () => {
    for (const entry of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(entry.content);
      const headings = extractDocHeadings(entry.content);
      expect(blocks.length).toBeGreaterThan(15);
      expect(headings.length).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
      expect(blocks.some((b) => b.type === "ul" || b.type === "ol")).toBe(true);
    }

    const techBlocks = parseMarkdownBlocks(techArchDoc);
    expect(techBlocks.some((b) => b.type === "code")).toBe(true);
  });

  it("renders inline markdown across every block of all 4 docs without re-entrancy loops", () => {
    for (const entry of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(entry.content);
      for (let i = 0; i < blocks.length; i++) {
        const blk = blocks[i];
        if (blk.type === "paragraph" || blk.type === "heading") {
          expect(renderInlineMarkdown(blk.text, `${entry.id}-${i}`).length).toBeGreaterThan(0);
        } else if (blk.type === "ul" || blk.type === "ol") {
          for (const item of blk.items) {
            expect(renderInlineMarkdown(item, `${entry.id}-li-${i}`).length).toBeGreaterThan(0);
          }
        } else if (blk.type === "table") {
          for (const row of blk.rows) {
            for (const cell of row) {
              renderInlineMarkdown(cell, `${entry.id}-td-${i}`);
            }
          }
        }
      }
    }
    const nested = renderInlineMarkdown("Test **bold `code` & text** and **second**.", "nested");
    expect(nested.length).toBeGreaterThan(3);
  });

  it("contains ZERO forbidden UI emojis/dingbats and ZERO HTML injection tags or unsafe sinks", () => {
    for (const entry of PROJECT_DOCS) {
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(entry.content)).toBe(false);
      expect(FORBIDDEN_HTML_INJECTION_RE.test(entry.content)).toBe(false);
    }

    expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(drawerSourceRaw)).toBe(false);
    expect(drawerSourceRaw).not.toMatch(/dangerouslySetInnerHTML/);
    expect(drawerSourceRaw).not.toMatch(/\.innerHTML\s*=/);
    expect(drawerSourceRaw).not.toMatch(/\beval\s*\(/);
    expect(drawerSourceRaw).not.toMatch(/backdrop-filter\s*:/);
    expect(drawerSourceRaw).toContain("tvt:pause-bg-webgl");
    expect(drawerSourceRaw).toContain("createPortal");
  });
});
