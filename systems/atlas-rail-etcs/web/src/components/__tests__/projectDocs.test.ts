import { describe, expect, it } from 'vitest';
import { parseMarkdownBlocks, PROJECT_DOCS } from '../../docs/projectDocsData';
import { renderInlineMarkdown } from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\p{Extended_Pictographic}/u;
const FORBIDDEN_HTML_RE = /<\s*(script|iframe|object|embed|style|svg|img)\b|javascript:|on(error|load|click)\s*=/i;

describe('Wave 18 Project Documentation Dossier & Pure-JSX Markdown Parser', () => {
  it('loads all 4 separate standalone bilingual markdown files non-empty via ?raw imports', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.id)).toEqual([
      'overview',
      'user-guide',
      'tech-architecture',
      'engineering-skills',
    ]);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(3000);
      expect(doc.labelVi.length).toBeGreaterThan(4);
      expect(doc.labelEn.length).toBeGreaterThan(4);
    }
  });

  it('grounds every document in verified atlas-rail-etcs domain facts and bilingual structure', () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS.map((d) => d.content);

    // 01 Project Overview
    expect(overview).toContain('Gotthard-Alpine');
    expect(overview).toContain('UNISIG SUBSET-026');
    expect(overview).toContain('FRECCIAROSSA-1000');
    expect(overview).toContain('+42.03%');
    expect(overview).toContain('livingRailActors.ts');

    // 02 User Guide
    expect(guide).toContain('01 Cruise 300');
    expect(guide).toContain('02 Balise Handover');
    expect(guide).toContain('03 Auto Brake');
    expect(guide).toContain('04 Clear Block');
    expect(guide).toContain('Cab DMI');
    expect(guide).toContain('?replay=');

    // 03 Tech Stack & Architecture
    expect(arch).toContain('React ^19.0.0');
    expect(arch).toContain('Three.js ^0.174.0');
    expect(arch).toContain('.NET 10');
    expect(arch).toContain('StudioStageRuntime');
    expect(arch).toContain('tvt:pause-bg-webgl');
    expect(arch).toContain('OWASP Strict CSP');
    expect(arch).toContain('PointLight');

    // 04 Engineering Skills Matrix
    expect(skills).toContain('golden_vectors.json');
    expect(skills).toContain('EN 50163');
    expect(skills).toContain('fenceSync');
    expect(skills).toContain('OWASP');
  });

  it('enforces ZERO Unicode emojis/dingbats and ZERO raw HTML injection payloads in all 4 docs', () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        FORBIDDEN_EMOJI_RE.test(doc.content),
        `Forbidden emoji/dingbat detected in ${doc.filename}`,
      ).toBe(false);
      expect(
        FORBIDDEN_HTML_RE.test(doc.content),
        `Forbidden HTML/XSS payload detected in ${doc.filename}`,
      ).toBe(false);
    }
  });

  it('parses headings, tables, code blocks, lists & blockquotes cleanly for every document', () => {
    for (const doc of PROJECT_DOCS) {
      const { blocks, headings } = parseMarkdownBlocks(doc.content);
      expect(blocks.length).toBeGreaterThan(10);
      expect(headings.some((h) => h.level === 1)).toBe(true);
      expect(headings.filter((h) => h.level === 2).length).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === 'table')).toBe(true);
      expect(blocks.some((b) => b.type === 'blockquote')).toBe(true);
      expect(blocks.some((b) => b.type === 'list')).toBe(true);
    }

    const archParsed = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(archParsed.blocks.some((b) => b.type === 'code')).toBe(true);
  });

  it('renders nested inline bold/code/links across all 4 docs cleanly without regex re-entrancy loops', () => {
    for (const doc of PROJECT_DOCS) {
      const lines = doc.content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const nodes = renderInlineMarkdown(lines[i], `${doc.id}-${i}`);
        expect(Array.isArray(nodes)).toBe(true);
      }
    }
    const nested = renderInlineMarkdown('**`+42.03%` capacity** and *`EN 50163`*', 'nested');
    expect(nested.length).toBeGreaterThanOrEqual(3);
  });
});
