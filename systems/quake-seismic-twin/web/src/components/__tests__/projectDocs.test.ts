import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOCS,
  extractDocHeadings,
  parseMarkdownBlocks,
  renderInline,
} from '../ProjectDocsDrawer';

const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_INJECTION_PATTERNS: readonly RegExp[] = [
  /<script\b/i,
  /<iframe\b/i,
  /<object\b/i,
  /<embed\b/i,
  /\bjavascript:/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
];

describe('Wave 18 Project Documentation Dossier & Pure JSX Markdown Reader', () => {
  it('loads all 4 standalone markdown docs non-empty with distinct IDs and bilingual labels', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    const ids = new Set(PROJECT_DOCS.map((d) => d.id));
    expect(ids.size).toBe(4);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(2000);
      expect(doc.tabVi.trim().length).toBeGreaterThan(2);
      expect(doc.tabEn.trim().length).toBeGreaterThan(2);
      expect(doc.tabVi).not.toBe(doc.tabEn);
    }
  });

  it('grounds every document factually in real quake-seismic-twin codebase architecture', () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    // 01 Project Overview
    expect(overview.content).toContain('quake-seismic-twin');
    expect(overview.content).toContain('Hanks & Kanamori');
    expect(overview.content).toContain('LivingSeismicActors');
    expect(overview.content).toContain('SeismicActivityDirector');
    expect(overview.content).toContain('golden_vectors.json');
    expect(overview.content).toContain('72.0%');

    // 02 User Guide
    expect(guide.content).toContain('SAF M7.3');
    expect(guide.content).toContain('TOH M8.8');
    expect(guide.content).toContain('01 Urban Transit');
    expect(guide.content).toContain('02 P-Wave EEW Brake');
    expect(guide.content).toContain('03 S-Wave Dampen');
    expect(guide.content).toContain('04 Drone Inspect');
    expect(guide.content).toContain('Rule 12');

    // 03 Tech Architecture
    expect(arch.content).toContain('React 19.0.0');
    expect(arch.content).toContain('Three.js 0.174.0');
    expect(arch.content).toContain('Vite 6.2.0');
    expect(arch.content).toContain('FastAPI');
    expect(arch.content).toContain('StudioStageRuntime');
    expect(arch.content).toContain('fenceSync');
    expect(arch.content).toContain('PointLight');
    expect(arch.content).toContain('SeismicWavefieldGLSL');
    expect(arch.content).toContain('deterministicReplayCodec.ts');

    // 04 Engineering Skills Matrix
    expect(skills.content).toContain('Solution Architect');
    expect(skills.content).toContain('OpenAPI 3.1.0');
    expect(skills.content).toContain('WebCrypto SHA-256');
    expect(skills.content).toContain('SplitMix32');
    expect(skills.content).toContain('DisposableRegistry');
    expect(skills.content).toContain('Playwright');
  });

  it('contains zero UI emojis, zero dingbats, and zero raw HTML injection tags across all 4 docs', () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        FORBIDDEN_EMOJI_RE.test(doc.content),
        `Forbidden emoji/dingbat detected in ${doc.filename}`,
      ).toBe(false);

      for (const rx of FORBIDDEN_INJECTION_PATTERNS) {
        expect(
          rx.test(doc.content),
          `Forbidden injection pattern ${rx} detected in ${doc.filename}`,
        ).toBe(false);
      }
    }
  });

  it('parses headings, tables, lists, and code blocks cleanly for Quick Section Jump navigation', () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.content);
      const headings = extractDocHeadings(blocks);
      expect(blocks.length).toBeGreaterThan(10);
      expect(headings.length).toBeGreaterThanOrEqual(5);
      expect(blocks.some((b) => b.type === 'heading' && b.level === 1)).toBe(true);
      expect(blocks.some((b) => b.type === 'table')).toBe(true);
    }

    const techBlocks = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(techBlocks.some((b) => b.type === 'code')).toBe(true);
  });

  it('renders inline bold, code, italic, and safe links without re-entrant RegExp loops', () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.content);
      for (const b of blocks) {
        if (b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote') {
          expect(renderInline(b.text, doc.id).length).toBeGreaterThan(0);
        } else if (b.type === 'ul' || b.type === 'ol') {
          for (const item of b.items) {
            expect(renderInline(item, doc.id).length).toBeGreaterThan(0);
          }
        } else if (b.type === 'table') {
          for (const row of b.rows) {
            for (const cell of row) {
              expect(renderInline(cell, doc.id).length).toBeGreaterThan(0);
            }
          }
        }
      }
    }

    const unsafe = renderInline('[bad](javascript:alert(1)) **ok `code`**', 'sec');
    expect(unsafe.some((n) => typeof n === 'string' && n.includes('javascript:'))).toBe(true);
  });
});
