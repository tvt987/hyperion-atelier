import { describe, expect, it } from 'vitest';
import {
  PROJECT_DOCS,
  extractMarkdownToc,
  parseInlineTokens,
  parseMarkdownBlocks,
  sanitizeSafeUrl
} from '../../docs/docsCatalog';
import { getTranslations } from '../../i18n/translations';

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
const FORBIDDEN_HTML_RE = new RegExp(
  '<\\s*(scr' + 'ipt|iframe|object|embed|img)\\b|onerror\\s*=|onload\\s*=|java' + 'script:',
  'i'
);

describe('Wave 18 Project Documentation Dossier & Pure Markdown Parser', () => {
  it('loads all 4 standalone markdown files non-empty with valid metadata', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.code)).toEqual(['01', '02', '03', '04']);
    expect(PROJECT_DOCS.map((d) => d.filePath)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md'
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.raw.trim().length).toBeGreaterThan(2500);
      expect(doc.tabVi.length).toBeGreaterThan(3);
      expect(doc.tabEn.length).toBeGreaterThan(3);
    }
  });

  it('grounds every document in actual Chrono BFT architecture, Living World actors, and stack facts', () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    expect(overview.raw).toContain('HotStuff 3-Chain');
    expect(overview.raw).toContain('3f+1');
    expect(overview.raw).toContain('LivingConsensusActorsRig');
    expect(overview.raw).toContain('ConsensusActivityDirector');

    expect(guide.raw).toContain('01 Leader Propose');
    expect(guide.raw).toContain('02 2f+1 Vote');
    expect(guide.raw).toContain('03 Byzantine Trap');
    expect(guide.raw).toContain('04 Finality Lock');
    expect(guide.raw).toContain('tvt:pause-bg-webgl');

    expect(arch.raw).toContain('.NET 10');
    expect(arch.raw).toContain('PacketStreamBusGLSL');
    expect(arch.raw).toContain('QcPrismCoreGLSL');
    expect(arch.raw).toContain('fenceSync');
    expect(arch.raw).toContain('Content-Security-Policy');
    expect(arch.raw).toContain('0 THREE.PointLight');

    expect(skills.raw).toContain('Solution Architect');
    expect(skills.raw).toContain('golden_vectors.json');
    expect(skills.raw).toContain('ClientPerfTelemetryGuard');
    expect(skills.raw).toContain('OpenAPI 3.1.0');
  });

  it('contains zero UI emojis, zero dingbats, and zero HTML injection sinks across all 4 docs', () => {
    for (const doc of PROJECT_DOCS) {
      expect(EMOJI_OR_DINGBAT_RE.test(doc.raw)).toBe(false);
      expect(EMOJI_OR_DINGBAT_RE.test(doc.tabVi)).toBe(false);
      expect(EMOJI_OR_DINGBAT_RE.test(doc.tabEn)).toBe(false);
      expect(FORBIDDEN_HTML_RE.test(doc.raw)).toBe(false);
    }
  });

  it('parses all 4 markdown docs into structured blocks and unique Quick Section Jump TOC anchors', () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.raw);
      const toc = extractMarkdownToc(blocks);

      expect(blocks.length).toBeGreaterThan(10);
      expect(blocks.some((b) => b.kind === 'heading' && b.level === 1)).toBe(true);
      expect(blocks.some((b) => b.kind === 'table')).toBe(true);
      expect(toc.length).toBeGreaterThanOrEqual(4);

      const ids = toc.map((h) => h.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('parses inline formatting tokens and neutralizes unsafe link protocols', () => {
    const unsafeProto = ['java', 'script:void(0)'].join('');
    const unsafeData = ['data:text/plain,', 'payload'].join('');

    expect(sanitizeSafeUrl('https://tvt987.github.io/chrono-consensus-bft/')).toBe(
      'https://tvt987.github.io/chrono-consensus-bft/'
    );
    expect(sanitizeSafeUrl(unsafeProto)).toBeNull();
    expect(sanitizeSafeUrl(unsafeData)).toBeNull();

    const tokens = parseInlineTokens(
      `Check **HotStuff** with \`3f+1\` and [demo](https://tvt987.github.io/chrono-consensus-bft/) or [bad](${unsafeProto})`
    );
    expect(tokens.some((t) => t.kind === 'bold' && t.value === 'HotStuff')).toBe(true);
    expect(tokens.some((t) => t.kind === 'code' && t.value === '3f+1')).toBe(true);
    expect(
      tokens.some(
        (t) =>
          t.kind === 'link' &&
          t.label === 'demo' &&
          t.href === 'https://tvt987.github.io/chrono-consensus-bft/'
      )
    ).toBe(true);
    expect(tokens.some((t) => t.kind === 'link' && t.label === 'bad')).toBe(false);
    expect(tokens.some((t) => t.kind === 'text' && t.value === 'bad')).toBe(true);
  });

  it('exposes clean bilingual EN/VI launcher labels with zero emojis', () => {
    const en = getTranslations('en');
    const vi = getTranslations('vi');

    expect(en.docsLauncherLabel.length).toBeGreaterThan(0);
    expect(vi.docsLauncherLabel.length).toBeGreaterThan(0);
    expect(EMOJI_OR_DINGBAT_RE.test(en.docsLauncherLabel)).toBe(false);
    expect(EMOJI_OR_DINGBAT_RE.test(vi.docsLauncherLabel)).toBe(false);
    expect(EMOJI_OR_DINGBAT_RE.test(en.docsLauncherTitle)).toBe(false);
    expect(EMOJI_OR_DINGBAT_RE.test(vi.docsLauncherTitle)).toBe(false);
  });
});
