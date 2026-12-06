import { describe, expect, it } from 'vitest';
import overviewDoc from '../../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../../docs/02-user-guide.md?raw';
import techArchDoc from '../../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../../docs/04-engineering-skills.md?raw';
import {
  parseMarkdownBlocks,
  PROJECT_DOCS_ENTRIES,
} from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_OR_DINGBAT = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
const FORBIDDEN_HTML_INJECTION =
  /<script\b|<iframe\b|<object\b|<embed\b|javascript:|onerror\s*=|onload\s*=/i;

describe('HYPERION ATELIER v20.0 — Wave 18 Standalone Markdown Dossier & Pure-JSX Parser', () => {
  it('loads all 4 standalone bilingual markdown files non-empty and wired 1:1 into PROJECT_DOCS_ENTRIES', () => {
    const rawDocs = [overviewDoc, userGuideDoc, techArchDoc, skillsDoc];
    expect(PROJECT_DOCS_ENTRIES).toHaveLength(4);
    expect(PROJECT_DOCS_ENTRIES.map((d) => d.fileName)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (let i = 0; i < rawDocs.length; i += 1) {
      const content = rawDocs[i];
      expect(typeof content).toBe('string');
      expect(content.trim().length).toBeGreaterThan(1500);
      expect(PROJECT_DOCS_ENTRIES[i].content).toBe(content);
    }
  });

  it('contains grounded factual codebase sections across Overview, User Guide, Tech Architecture & Engineering Skills', () => {
    // 01 Overview
    expect(overviewDoc).toContain('Hyperion Atelier v20.0');
    expect(overviewDoc).toContain('68');
    expect(overviewDoc).toContain('65');
    expect(overviewDoc).toContain('TVT Studio v18.0');
    expect(overviewDoc).toContain('TVT Pro Tools v9.0');

    // 02 User Guide
    expect(userGuideDoc).toContain('Monoliths');
    expect(userGuideDoc).toContain('3D Constellation');
    expect(userGuideDoc).toContain('4-Domain War-Room');
    expect(userGuideDoc).toContain('Consistent Hashing Ring');
    expect(userGuideDoc).toContain('Raft Consensus Quorum');
    expect(userGuideDoc).toContain('HNSW 384-d Vector Graph');

    // 03 Tech Architecture
    expect(techArchDoc).toContain('react ^19.0.0');
    expect(techArchDoc).toContain('three ^0.174.0');
    expect(techArchDoc).toContain('ShowcasePrismSheenGLSL');
    expect(techArchDoc).toContain('tvt:pause-bg-webgl');
    expect(techArchDoc).toContain('wave8-systems-ci.yml');
    expect(techArchDoc).toContain('PointLight');

    // 04 Engineering Skills
    expect(skillsDoc).toContain('ECOSYSTEM_MANIFEST');
    expect(skillsDoc).toContain('federatedCascadeKernel.ts');
    expect(skillsDoc).toContain('simulationCore.ts');
    expect(skillsDoc).toContain('ProjectDocsDrawer.tsx');
  });

  it('enforces zero UI emojis, zero dingbats, and zero HTML injection payloads across all 4 docs and labels', () => {
    for (const entry of PROJECT_DOCS_ENTRIES) {
      const combined = [
        entry.labelVi,
        entry.labelEn,
        entry.subtitleVi,
        entry.subtitleEn,
        entry.content,
      ].join('\n');
      expect(
        FORBIDDEN_EMOJI_OR_DINGBAT.test(combined),
        `Forbidden emoji or dingbat in ${entry.fileName}`
      ).toBe(false);
      expect(
        FORBIDDEN_HTML_INJECTION.test(entry.content),
        `Forbidden HTML injection pattern in ${entry.fileName}`
      ).toBe(false);
    }
  });

  it('parses headings, quick-jump section anchors, tables, code blocks, and lists cleanly in pure TypeScript', () => {
    for (const entry of PROJECT_DOCS_ENTRIES) {
      const { blocks, sections } = parseMarkdownBlocks(entry.content);
      expect(blocks.length).toBeGreaterThan(8);
      expect(sections.filter((s) => s.level === 2).length).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === 'heading' && b.level === 1)).toBe(true);
    }

    const techParsed = parseMarkdownBlocks(techArchDoc);
    expect(techParsed.blocks.some((b) => b.type === 'table')).toBe(true);
    expect(techParsed.blocks.some((b) => b.type === 'code')).toBe(true);
    expect(techParsed.blocks.some((b) => b.type === 'blockquote')).toBe(true);

    const guideParsed = parseMarkdownBlocks(userGuideDoc);
    expect(guideParsed.blocks.some((b) => b.type === 'ol')).toBe(true);
    expect(guideParsed.blocks.some((b) => b.type === 'table')).toBe(true);
  });
});
