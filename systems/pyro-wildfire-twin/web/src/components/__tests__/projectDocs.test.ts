import { describe, expect, it } from "vitest";
import { PROJECT_DOCS_CATALOG } from "../../docs/projectDocsCatalog";

const EMOJI_AND_DINGBAT_RE = /[\u2600-\u27BF]|\p{Extended_Pictographic}/u;
const DANGEROUS_HTML_RE =
  /<\s*(script|iframe|object|embed|style|svg)\b|javascript:|on(error|load|click|mouseover)\s*=/i;

describe("Wave 18 Project Documentation Dossier (4 Standalone Bilingual Markdown Files)", () => {
  it("loads all 4 ordered standalone markdown documents with distinct IDs and substantial content", () => {
    expect(PROJECT_DOCS_CATALOG).toHaveLength(4);
    expect(PROJECT_DOCS_CATALOG.map((d) => d.code)).toEqual(["01", "02", "03", "04"]);
    expect(PROJECT_DOCS_CATALOG.map((d) => d.filename)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(doc.content.trim().length, `${doc.filename} too short`).toBeGreaterThanOrEqual(2000);
      expect(doc.content.startsWith(`# ${doc.code}.`)).toBe(true);
      expect(doc.tabLabelVi.trim().length).toBeGreaterThan(0);
      expect(doc.tabLabelEn.trim().length).toBeGreaterThan(0);
    }
  });

  it("grounds all 4 documents in real PyroTwin physics, Living World 3D, GPU runtime & CSP architecture", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS_CATALOG.map((d) => d.content);

    // 01 Project Overview
    expect(overview).toContain("Rothermel");
    expect(overview).toContain("Phos-Chek");
    expect(overview).toContain("LivingWildfireActors");
    expect(overview).toContain("Bell-412");
    expect(overview).toContain("DC-10");
    expect(overview).toContain("Doppler");
    expect(overview).toContain("Dozer");
    expect(overview).toContain("SHA-256");

    // 02 User Guide
    expect(guide).toContain("01 Doppler Recon");
    expect(guide).toContain("02 VLAT & Dozer");
    expect(guide).toContain("03 Wind Gust");
    expect(guide).toContain("04 Line Held");
    expect(guide).toContain("FLIR IR");
    expect(guide).toContain("ICS-209");

    // 03 Tech Stack & Architecture
    expect(arch).toContain("StudioStageRuntime");
    expect(arch).toContain("SwiftShader");
    expect(arch).toContain("PointLight");
    expect(arch).toContain("TerrainSplatFogGLSL");
    expect(arch).toContain("WildfireFrontGLSL");
    expect(arch).toContain("LidarScanConeGLSL");
    expect(arch).toContain("EmeraldContainmentCrownGLSL");
    expect(arch).toContain("TelemetryUplinkArcGLSL");
    expect(arch).toContain("tvt:pause-bg-webgl");
    expect(arch).toContain("default-src 'self'");

    // 04 Engineering Skills Matrix
    expect(skills).toContain("golden_vectors.json");
    expect(skills).toContain("OpenAPI 3.1.0");
    expect(skills).toContain("InstancedMesh");
    expect(skills).toContain("RFC 7946 GeoJSON");
    expect(skills).toContain("CAP v1.2");
  });

  it("contains structured Markdown headings and GFM tables in every document", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const h2Matches = doc.content.match(/^##\s+.+$/gm) ?? [];
      expect(h2Matches.length, `${doc.filename} should contain >= 3 H2 sections`).toBeGreaterThanOrEqual(3);
      expect(doc.content, `${doc.filename} should contain Markdown tables`).toContain("| :---");
    }
  });

  it("contains ZERO Unicode emojis, ZERO dingbats, and ZERO HTML/script injection tags", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(
        EMOJI_AND_DINGBAT_RE.test(doc.content),
        `Emoji or dingbat detected in ${doc.filename}`,
      ).toBe(false);
      expect(
        EMOJI_AND_DINGBAT_RE.test(doc.tabLabelVi + doc.tabLabelEn + doc.subtitleVi + doc.subtitleEn),
        `Emoji or dingbat detected in catalog metadata for ${doc.id}`,
      ).toBe(false);
      expect(
        DANGEROUS_HTML_RE.test(doc.content),
        `Dangerous HTML/script tag detected in ${doc.filename}`,
      ).toBe(false);
    }
  });
});
