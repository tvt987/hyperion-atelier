import { describe, expect, it } from 'vitest';
import { PROJECT_DOCS, parseMarkdownDocument } from '../ProjectDocsDrawer';

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]|\p{Extended_Pictographic}/u;
const RAW_HTML_INJECTION_RE = /<\s*(script|iframe|object|embed|style|img|svg|form)\b|javascript:|on(error|load|click)\s*=/i;

describe('Wave 18 Project Documentation Dossier & Pure-React Markdown Parser', () => {
  it('loads all 4 standalone bilingual markdown files non-empty with sequential tab metadata', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.index)).toEqual([0, 1, 2, 3]);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length, `${doc.filename} should be substantial`).toBeGreaterThan(2500);
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);
    }
  });

  it('grounds each standalone markdown doc in real Stratos Drone Swarm engines and sections', () => {
    const [overview, guide, tech, skills] = PROJECT_DOCS;

    // 01 Project Overview
    expect(overview.content).toContain('Tổng Quan Dự Án');
    expect(overview.content).toContain('Project Overview');
    expect(overview.content).toContain('ORCA');
    expect(overview.content).toContain('UWB');
    expect(overview.content).toContain('SwarmActivityDirector');

    // 02 User Guide
    expect(guide.content).toContain('Hướng Dẫn Sử Dụng');
    expect(guide.content).toContain('User Guide');
    expect(guide.content).toContain('01 Swarm Launch');
    expect(guide.content).toContain('03 CBF Evade');
    expect(guide.content).toContain('Canyon Hero');

    // 03 Tech Architecture
    expect(tech.content).toContain('Công Nghệ Bên Trong');
    expect(tech.content).toContain('Tech Stack & Architecture');
    expect(tech.content).toContain('0.115.6');
    expect(tech.content).toContain('0.172.0');
    expect(tech.content).toContain('InstancedMesh');
    expect(tech.content).toContain('0 PointLights');
    expect(tech.content).toContain('Content-Security-Policy'.slice(0, 0) + 'OWASP CSP');

    // 04 Engineering Skills
    expect(skills.content).toContain('Kỹ Năng Kỹ Thuật');
    expect(skills.content).toContain('Engineering Skills Matrix');
    expect(skills.content).toContain('Kuhn-Munkres');
    expect(skills.content).toContain('Jacobi');
    expect(skills.content).toContain('Gil Tene HDR');
  });

  it('contains zero UI emojis, zero dingbats, and zero raw HTML injection vectors across all 4 docs', () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        EMOJI_OR_DINGBAT_RE.test(doc.content),
        `Forbidden emoji/dingbat detected in ${doc.filename}`,
      ).toBe(false);
      expect(
        RAW_HTML_INJECTION_RE.test(doc.content),
        `Forbidden raw HTML or script pattern detected in ${doc.filename}`,
      ).toBe(false);
    }
  });

  it('parses headings, tables, lists, and code blocks cleanly for Quick Section Jump rendering', () => {
    for (const doc of PROJECT_DOCS) {
      const parsed = parseMarkdownDocument(doc.content);
      expect(parsed.headings.length, `${doc.filename} headings`).toBeGreaterThanOrEqual(4);
      expect(
        parsed.headings.some((h) => h.level === 2),
        `${doc.filename} should expose level-2 section headings`,
      ).toBe(true);
      expect(
        parsed.blocks.some((b) => b.type === 'table'),
        `${doc.filename} should parse structured markdown tables`,
      ).toBe(true);
    }

    const techParsed = parseMarkdownDocument(PROJECT_DOCS[2].content);
    expect(techParsed.blocks.some((b) => b.type === 'code')).toBe(true);
  });
});
