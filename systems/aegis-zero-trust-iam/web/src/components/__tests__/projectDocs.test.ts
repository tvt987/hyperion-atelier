import { describe, expect, it } from "vitest";
import { PROJECT_DOCS, parseMarkdownBlocks } from "../ProjectDocsDrawer";
import drawerSource from "../ProjectDocsDrawer.tsx?raw";

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const RAW_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed|style|img|svg|form|input|link|meta)\b|javascript:|on(error|load|click)\s*=/i;

describe("Wave 18 Project Docs Dossier & Pure JSX Reader (aegis-zero-trust-iam)", () => {
  it("loads all 4 standalone markdown docs non-empty with distinct filenames and bilingual labels", () => {
    expect(PROJECT_DOCS).toHaveLength(4);

    const expectedFiles = [
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ];

    PROJECT_DOCS.forEach((doc, idx) => {
      expect(doc.fileName).toBe(expectedFiles[idx]);
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);
      expect(doc.markdown.trim().length).toBeGreaterThan(3000);
      expect(doc.markdown.charCodeAt(0)).not.toBe(0xfeff);
    });
  });

  it("grounds all 4 standalone markdown docs in factual Aegis Zero-Trust IAM architecture & telemetry", () => {
    const [overview, guide, tech, skills] = PROJECT_DOCS.map((d) => d.markdown);

    // 01 Project Overview — Wave 21D Non-Human Cryptographic Hardware Actors
    expect(overview).toContain("Aegis Zero-Trust IAM");
    expect(overview).toContain("Zanzibar");
    expect(overview).toContain("SPIFFE");
    expect(overview).toContain("-90.9%");
    expect(overview).toContain("8,640x");
    expect(overview).toContain("CitadelActivityDirector");
    expect(overview).toContain("Twin Automated Hex-Laser Gatekeeper Turrets");
    expect(overview).toContain("Autonomous SPIFFE SVID Key-Courier Shuttles");
    expect(overview).toContain("Drop-Down Magnetic Quarantine Vault Cage");
    for (const md of [overview, guide, tech, skills]) {
      expect(md).not.toMatch(
        /Chief\s+Zero-Trust\s+Security\s+Architect|Chief\s+Security\s+Architect|Kiến Trúc Sư An Ninh|Kiến trúc sư trưởng|nhân vật 3D/i,
      );
    }

    // 02 User Guide
    expect(guide).toContain("Citadel Hero");
    expect(guide).toContain("Breach Ring");
    expect(guide).toContain("Crown HSM");
    expect(guide).toContain("Top-Down");
    expect(guide).toContain("svid-issue");
    expect(guide).toContain("mtls-verify");
    expect(guide).toContain("rogue-trap");
    expect(guide).toContain("citadel-lock");
    expect(guide).toContain("tvt:pause-bg-webgl");
    expect(guide).toContain("Zanzibar ReBAC");

    // 03 Tech Stack & Architecture
    expect(tech).toContain("React ^19.0.0");
    expect(tech).toContain("Three.js ^0.170.0");
    expect(tech).toContain("Vite ^6.0.6");
    expect(tech).toContain(".NET 10.0");
    expect(tech).toContain("AirlockGateShockwaveGLSL");
    expect(tech).toContain("SvidTokenStreamGLSL");
    expect(tech).toContain("RotundaSkylightDomeGLSL");
    expect(tech).toContain("SectionCutawayGLSL");
    expect(tech).toContain("VolumetricFieldGLSL");
    expect(tech).toContain("fenceSync");
    expect(tech).toContain("PointLight");
    expect(tech).toContain("default-src 'self'");
    expect(tech).toContain("tests/golden_vectors.json");

    // 04 Engineering Skills
    expect(skills).toContain("Solution Architect");
    expect(skills).toContain("ADR-001");
    expect(skills).toContain("ADR-002");
    expect(skills).toContain("122/122");
    expect(skills).toContain("DisposableRegistry");
    expect(skills).toContain("StageScratchPool");
    expect(skills).toContain("Playwright");
  });

  it("parses headings, tables, lists, and code blocks cleanly via pure JSX block parser", () => {
    for (const doc of PROJECT_DOCS) {
      const { blocks, headings } = parseMarkdownBlocks(doc.markdown);
      expect(headings.some((h) => h.level === 1)).toBe(true);
      expect(headings.filter((h) => h.level === 2).length).toBeGreaterThanOrEqual(3);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
      expect(blocks.some((b) => b.type === "ul" || b.type === "ol")).toBe(true);
      expect(blocks.some((b) => b.type === "paragraph")).toBe(true);
    }

    const techParsed = parseMarkdownBlocks(PROJECT_DOCS[2].markdown);
    expect(techParsed.blocks.some((b) => b.type === "code")).toBe(true);
  });

  it("enforces zero UI emojis, zero dingbats, and zero raw HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      expect(doc.markdown).not.toMatch(EMOJI_OR_DINGBAT_RE);
      expect(doc.markdown).not.toMatch(RAW_HTML_INJECTION_RE);
      expect(doc.tabLabelVi).not.toMatch(EMOJI_OR_DINGBAT_RE);
      expect(doc.tabLabelEn).not.toMatch(EMOJI_OR_DINGBAT_RE);
    }
  });

  it("verifies ProjectDocsDrawer uses pure React JSX, portal, WebGL pause, Escape close & zero unsafe sinks", () => {
    expect(drawerSource).not.toContain("dangerouslySetInnerHTML");
    expect(drawerSource).not.toMatch(/\binnerHTML\b/);
    expect(drawerSource).not.toMatch(/\beval\s*\(/);
    expect(drawerSource).not.toMatch(/new\s+Function\s*\(/);
    expect(drawerSource).not.toMatch(EMOJI_OR_DINGBAT_RE);
    expect(drawerSource).toContain("createPortal");
    expect(drawerSource).toContain("tvt:pause-bg-webgl");
    expect(drawerSource).toContain('e.key === "Escape"');
    expect(drawerSource).toContain('data-testid="project-docs-drawer"');
    expect(drawerSource).toContain("project-docs-tab-");
  });
});
