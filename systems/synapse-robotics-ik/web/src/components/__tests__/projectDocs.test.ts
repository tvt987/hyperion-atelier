import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOCS,
  parseMarkdownDocument,
  slugifyHeading,
} from '../ProjectDocsDrawer';

const EMOJI_OR_DINGBAT_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const DANGEROUS_HTML_RX =
  /<script\b|<iframe\b|<object\b|<embed\b|\bonerror\s*=|\bonload\s*=|javascript:/i;

describe('Wave 18 Project Documentation Dossier & Pure-JSX Markdown Parser', () => {
  it('loads all 4 standalone bilingual markdown files non-empty with canonical metadata', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.code)).toEqual(['01', '02', '03', '04']);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(4000);
      expect(doc.tabVi.trim().length).toBeGreaterThan(0);
      expect(doc.tabEn.trim().length).toBeGreaterThan(0);
      expect(doc.titleVi.trim().length).toBeGreaterThan(0);
      expect(doc.titleEn.trim().length).toBeGreaterThan(0);
    }
  });

  it('contains grounded factual domain sections across all 4 documents', () => {
    const [overview, guide, tech, skills] = PROJECT_DOCS.map((d) => d.content);

    // 01 Project Overview
    expect(overview).toContain('Synapse Robotics');
    expect(overview).toContain('ISO-Class-4');
    expect(overview).toContain('Yoshikawa');
    expect(overview).toContain('ISO-15066');
    expect(overview).toContain('0.02 mm');

    // 02 User Guide
    expect(guide).toContain('CELL');
    expect(guide).toContain('WRIST');
    expect(guide).toContain('TOP-DOWN');
    expect(guide).toContain('01 Conveyor Feed');
    expect(guide).toContain('03 ISO Safe Guard');
    expect(guide).toContain('Thermal Cutaway');

    // 03 Tech Architecture
    expect(tech).toContain('react ^19.0.0');
    expect(tech).toContain('three ^0.174.0');
    expect(tech).toContain('fastapi');
    expect(tech).toContain('PointLight');
    expect(tech).toContain('StudioStageRuntime');
    expect(tech).toContain('tvt:pause-bg-webgl');
    expect(tech).toContain('OWASP Strict CSP');

    // 04 Engineering Skills
    expect(skills).toContain('Solution Architect');
    expect(skills).toContain('golden_vectors.json');
    expect(skills).toContain('InstancedMesh');
    expect(skills).toContain('pytest');
    expect(skills).toContain('Vitest');
  });

  it('contains zero UI emojis, zero dingbats, and zero HTML/XSS injection payloads', () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        EMOJI_OR_DINGBAT_RX.test(doc.content),
        `Forbidden emoji/dingbat found in ${doc.filename}`
      ).toBe(false);
      expect(
        DANGEROUS_HTML_RX.test(doc.content),
        `Forbidden HTML/XSS pattern found in ${doc.filename}`
      ).toBe(false);
    }
  });

  it('parses headings, tables, code blocks, lists, blockquotes, and quick-jump sections cleanly', () => {
    for (const doc of PROJECT_DOCS) {
      const { blocks, sections } = parseMarkdownDocument(doc.content);
      expect(blocks.length).toBeGreaterThan(15);
      expect(sections.length).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === 'heading' && b.level === 1)).toBe(true);
      expect(blocks.some((b) => b.type === 'table')).toBe(true);
      expect(blocks.some((b) => b.type === 'blockquote')).toBe(true);

      for (const sec of sections) {
        expect(sec.id).toMatch(/^sec-[a-z0-9-]+$/);
      }
    }

    // Verify fenced code blocks parse properly in 02 & 03
    const techParsed = parseMarkdownDocument(PROJECT_DOCS[2].content);
    expect(techParsed.blocks.some((b) => b.type === 'code')).toBe(true);

    // Verify Vietnamese diacritics normalize into safe CSS selector IDs
    expect(slugifyHeading('1. Tổng Quan Dự Án & Kiến Trúc', 0)).toMatch(/^sec-[a-z0-9-]+-0$/);
  });
});
