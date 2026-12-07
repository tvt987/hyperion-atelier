import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOCS,
  parseMarkdownBlocks,
  sanitizeRawMarkdown,
} from '../../docs/projectDocsCatalog';
import drawerSource from '../ProjectDocsDrawer.tsx?raw';

const EMOJI_AND_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_RE = /<\s*(script|iframe|object|embed)\b|javascript:|onerror\s*=|onload\s*=/i;

describe('Wave 18 Project Documentation Dossier & Pure-JSX Reader', () => {
  it('loads all 4 standalone markdown docs non-empty with canonical metadata', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.tabIndex)).toEqual([0, 1, 2, 3]);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.length, doc.filename).toBeGreaterThan(2000);
      expect(doc.tabLabelVi.length, doc.filename).toBeGreaterThan(3);
      expect(doc.tabLabelEn.length, doc.filename).toBeGreaterThan(3);
    }
  });

  it('contains codebase-grounded bilingual content and required sections across all 4 docs', () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS.map((d) => d.content);

    // 01 Project Overview
    expect(overview).toContain('SCT Inst');
    expect(overview).toContain('ISO 13616');
    expect(overview).toContain('TARGET2');
    expect(overview).toContain('Living World');
    expect(overview).toContain('-76,3%');
    expect(overview).toContain('Optical AML Graph-Scanner Prism');
    expect(overview).toContain('Rail-Shuttles');
    expect(overview).toContain('Netting Press');
    expect(overview).not.toMatch(/ECB Officer|Chuyên Viên Thanh Toán/i);

    // 02 User Guide
    expect(guide).toContain('Promenade');
    expect(guide).toContain('AM02');
    expect(guide).toContain('TM01');
    expect(guide).toContain('RR04');
    expect(guide).toContain('Deep Workbench');
    expect(guide).toContain('Auto: ON');
    expect(guide).toContain('Rail-Shuttle Ingest');
    expect(guide).toContain('Netting Press');
    expect(guide).toContain('AML Prism Scan');
    expect(guide).not.toMatch(/Chuyên viên ECB|ECB Officer/i);

    // 03 Tech Architecture
    expect(arch).toContain('net10.0');
    expect(arch).toContain('^19.0.0');
    expect(arch).toContain('^0.174.0');
    expect(arch).toContain('0 PointLights');
    expect(arch).toContain('fenceSync');
    expect(arch).toContain('tvt:pause-bg-webgl');
    expect(arch).toContain('Content Security Policy');

    // 04 Engineering Skills
    expect(skills).toContain('Solution Architect');
    expect(skills).toContain('Jaro-Winkler');
    expect(skills).toContain('xUnit');
    expect(skills).toContain('Vitest');
    expect(skills).toContain('Playwright');
  });

  it('parses headings, tables, lists, code fences, and Quick Section Jump anchors cleanly', () => {
    for (const doc of PROJECT_DOCS) {
      const { blocks, sections } = parseMarkdownBlocks(doc.content);
      expect(blocks.length, doc.filename).toBeGreaterThan(8);
      expect(sections.length, doc.filename).toBeGreaterThanOrEqual(4);
      expect(blocks[0].kind, doc.filename).toBe('heading');
      expect(blocks.some((b) => b.kind === 'table'), doc.filename).toBe(true);
    }

    const archParsed = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(archParsed.blocks.some((b) => b.kind === 'code')).toBe(true);
    expect(sanitizeRawMarkdown('\uFEFF# Title\r\nBody\r\n')).toBe('# Title\nBody');
  });

  it('enforces zero UI emojis, zero HTML/XSS injection, createPortal, and tvt:pause-bg-webgl', () => {
    for (const doc of PROJECT_DOCS) {
      expect(doc.content, doc.filename).not.toMatch(EMOJI_AND_DINGBAT_RE);
      expect(doc.content, doc.filename).not.toMatch(FORBIDDEN_HTML_RE);
      expect(doc.tabLabelVi).not.toMatch(EMOJI_AND_DINGBAT_RE);
      expect(doc.tabLabelEn).not.toMatch(EMOJI_AND_DINGBAT_RE);
    }

    expect(drawerSource).not.toMatch(EMOJI_AND_DINGBAT_RE);
    expect(drawerSource).not.toContain('dangerouslySetInnerHTML');
    expect(drawerSource).not.toContain('innerHTML');
    expect(drawerSource).not.toMatch(/\beval\s*\(/);
    expect(drawerSource).not.toMatch(/new\s+Function\s*\(/);
    expect(drawerSource).not.toContain('backdrop-filter');
    expect(drawerSource).toContain('createPortal');
    expect(drawerSource).toContain('tvt:pause-bg-webgl');
    expect(drawerSource).toContain('project-docs-drawer');
    expect(drawerSource).toContain('project-docs-tab-');
  });
});
