import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DOC_FILES = [
  '01-project-overview.md',
  '02-user-guide.md',
  '03-tech-architecture.md',
  '04-engineering-skills.md',
] as const;

const FORBIDDEN_EMOJI_OR_DINGBAT = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_RAW_HTML = /<(script|iframe|object|embed|img|svg|style|form|input|link|meta)\b|on(?:error|load|click|mouseover)\s*=|javascript:/i;

describe('NovaMart Live v4.0 — Wave 18 Documentation Dossier & Interactive Reader', () => {
  it('loads all 4 standalone markdown docs non-empty and identically mirrored in web/docs and repo root docs/', () => {
    for (const filename of DOC_FILES) {
      const webPath = resolve(process.cwd(), 'docs', filename);
      const rootPath = resolve(process.cwd(), '..', 'docs', filename);

      const webContent = readFileSync(webPath, 'utf-8');
      const rootContent = readFileSync(rootPath, 'utf-8');

      expect(webContent.length, `${filename} should have rich technical content`).toBeGreaterThan(2500);
      expect(webContent, `${filename} must have an H1 title`).toMatch(/^#\s+/m);
      expect(webContent, `${filename} must have structured H2 sections`).toMatch(/^##\s+/m);
      expect(rootContent, `${filename} root mirror must match web/docs byte-for-byte`).toBe(webContent);
    }
  });

  it('contains zero forbidden UI emojis, zero dingbats, and zero raw HTML injection tags in all 4 docs', () => {
    for (const filename of DOC_FILES) {
      const content = readFileSync(resolve(process.cwd(), 'docs', filename), 'utf-8');
      expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(content), `${filename} must contain 0 emojis/dingbats`).toBe(false);
      expect(FORBIDDEN_RAW_HTML.test(content), `${filename} must contain 0 raw HTML injection tags`).toBe(false);
    }
  });

  it('grounds all 4 docs in real NovaMart v4.0 codebase capabilities', () => {
    const overview = readFileSync(resolve(process.cwd(), 'docs', '01-project-overview.md'), 'utf-8');
    const guide = readFileSync(resolve(process.cwd(), 'docs', '02-user-guide.md'), 'utf-8');
    const arch = readFileSync(resolve(process.cwd(), 'docs', '03-tech-architecture.md'), 'utf-8');
    const skills = readFileSync(resolve(process.cwd(), 'docs', '04-engineering-skills.md'), 'utf-8');

    expect(overview).toContain('MC Bảo Trâm');
    expect(overview).toContain('Escrow');
    expect(overview).toContain('5,000+ RPS');
    expect(overview).toContain('VietQR');

    expect(guide).toContain('MC Bảo Trâm');
    expect(guide).toContain('Buyer Mode');
    expect(guide).toContain('Seller Mode');
    expect(guide).toContain('Arbiter Mode');
    expect(guide).toContain('VAT');
    expect(guide).toContain('Luhn');
    expect(guide).toContain('NovaPay');
    expect(guide).toContain('409');

    expect(arch).toContain('.NET 10');
    expect(arch).toContain('React 19.0.0');
    expect(arch).toContain('Three.js 0.174.0');
    expect(arch).toContain('StudioStageRuntime');
    expect(arch).toContain('FlashSaleConcurrencyEngine.cs');
    expect(arch).toContain('DisputeResolutionEngine.cs');
    expect(arch).toContain('AuthCheckoutValidator.cs');
    expect(arch).toContain('tvt:pause-bg-webgl');
    expect(arch).toContain('Content Security Policy');

    expect(skills).toContain('Solution Architect');
    expect(skills).toContain('golden_vectors.json');
    expect(skills).toContain('SwiftShader');
    expect(skills).toContain('OWASP');
  });

  it('enforces zero-XSS, zero-emoji, WebGL pause bus, and ?raw imports in ProjectDocsDrawer.tsx', () => {
    const drawerSrc = readFileSync(resolve(process.cwd(), 'src/components/ProjectDocsDrawer.tsx'), 'utf-8');
    const dtsSrc = readFileSync(resolve(process.cwd(), 'src/docs/markdown.d.ts'), 'utf-8');
    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

    expect(dtsSrc).toContain("declare module '*.md?raw'");

    expect(drawerSrc).not.toContain('dangerouslySetInnerHTML');
    expect(drawerSrc).not.toContain('innerHTML');
    expect(drawerSrc).not.toContain('eval(');
    expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(drawerSrc)).toBe(false);

    expect(drawerSrc).toContain('01-project-overview.md?raw');
    expect(drawerSrc).toContain('02-user-guide.md?raw');
    expect(drawerSrc).toContain('03-tech-architecture.md?raw');
    expect(drawerSrc).toContain('04-engineering-skills.md?raw');
    expect(drawerSrc).toContain('tvt:pause-bg-webgl');
    expect(drawerSrc).toContain('project-docs-launcher');
    expect(drawerSrc).toContain('project-docs-drawer');
    expect(drawerSrc).toContain('project-docs-tab-');

    expect(appSrc).toContain("lazy(() => import('./components/ProjectDocsDrawer'))");
  });
});
