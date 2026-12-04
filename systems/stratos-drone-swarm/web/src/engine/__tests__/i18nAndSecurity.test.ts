import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../../i18n/translations';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

function flattenStrings(obj: unknown, prefix = ''): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (typeof obj === 'string') {
    out.push([prefix, obj]);
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      out.push(...flattenStrings(v, prefix ? `${prefix}.${k}` : k));
    }
  }
  return out;
}

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') {
        files.push(...collectSourceFiles(full));
      }
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

describe('i18n bilingual parity, zero-emoji & OWASP SAST security guards', () => {
  it('maintains 100% EN / VI translation key symmetry with non-empty values', () => {
    const enFlat = flattenStrings(TRANSLATIONS.en);
    const viFlat = flattenStrings(TRANSLATIONS.vi);
    expect(enFlat.map(([k]) => k)).toEqual(viFlat.map(([k]) => k));
    for (const [k, v] of [...enFlat, ...viFlat]) {
      expect(v.trim().length, `Empty i18n key ${k}`).toBeGreaterThan(0);
    }
  });

  it('contains zero UI emojis in EN and VI dictionaries', () => {
    const allStrings = [...flattenStrings(TRANSLATIONS.en), ...flattenStrings(TRANSLATIONS.vi)];
    for (const [k, v] of allStrings) {
      expect(EMOJI_REGEX.test(v), `Emoji found in translation key ${k}: ${v}`).toBe(false);
    }
  });

  it('contains zero emojis and zero unsafe DOM/eval SAST sinks across web/src', () => {
    const srcRoot = resolve(CURRENT_DIR, '..', '..');
    const files = collectSourceFiles(srcRoot);
    expect(files.length).toBeGreaterThanOrEqual(10);

    const forbidden = [
      'dangerouslySetInnerHTML',
      '.innerHTML',
      'document.write(',
      'eval(',
      'new Function(',
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(EMOJI_REGEX.test(content), `Emoji detected in ${file}`).toBe(false);
      for (const sink of forbidden) {
        expect(content.includes(sink), `SAST sink "${sink}" found in ${file}`).toBe(false);
      }
    }
  });

  it('uses replaceChildren() for WebGL DOM mount in TacticalAirspaceScene', () => {
    const scenePath = resolve(CURRENT_DIR, '..', '..', 'components', 'TacticalAirspaceScene.tsx');
    const content = readFileSync(scenePath, 'utf-8');
    expect(content).toContain('replaceChildren(');
    expect(content).toContain('OrbitControls');
  });

  it('enforces strict OWASP CSP meta tag without unsafe-eval in web/index.html', () => {
    const htmlPath = resolve(CURRENT_DIR, '..', '..', '..', 'index.html');
    const html = readFileSync(htmlPath, 'utf-8');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).not.toContain('unsafe-eval');
  });
});
