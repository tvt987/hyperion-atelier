import overviewRaw from '../../docs/01-project-overview.md?raw';
import userGuideRaw from '../../docs/02-user-guide.md?raw';
import techArchRaw from '../../docs/03-tech-architecture.md?raw';
import skillsRaw from '../../docs/04-engineering-skills.md?raw';

export interface ProjectDocEntry {
  readonly id: 'overview' | 'guide' | 'architecture' | 'skills';
  readonly tabIndex: 0 | 1 | 2 | 3;
  readonly code: '01' | '02' | '03' | '04';
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly content: string;
}

export interface DocSectionAnchor {
  readonly id: string;
  readonly level: 2 | 3;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'blockquote'; readonly lines: readonly string[] }
  | { readonly kind: 'hr' }
  | { readonly kind: 'code'; readonly lang: string; readonly code: string }
  | { readonly kind: 'ul'; readonly items: readonly string[] }
  | { readonly kind: 'ol'; readonly items: readonly string[] }
  | { readonly kind: 'table'; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] };

export function sanitizeRawMarkdown(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    tabIndex: 0,
    code: '01',
    filename: 'docs/01-project-overview.md',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    titleVi: 'Tổng Quan Dự Án',
    titleEn: 'Project Overview',
    content: sanitizeRawMarkdown(overviewRaw),
  },
  {
    id: 'guide',
    tabIndex: 1,
    code: '02',
    filename: 'docs/02-user-guide.md',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    titleVi: 'Hướng Dẫn Sử Dụng',
    titleEn: 'Interactive User Guide',
    content: sanitizeRawMarkdown(userGuideRaw),
  },
  {
    id: 'architecture',
    tabIndex: 2,
    code: '03',
    filename: 'docs/03-tech-architecture.md',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Tech Stack',
    titleVi: 'Công Nghệ Bên Trong',
    titleEn: 'Tech Stack & Architecture',
    content: sanitizeRawMarkdown(techArchRaw),
  },
  {
    id: 'skills',
    tabIndex: 3,
    code: '04',
    filename: 'docs/04-engineering-skills.md',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills',
    titleVi: 'Kỹ Năng Kỹ Thuật',
    titleEn: 'Engineering Skills Matrix',
    content: sanitizeRawMarkdown(skillsRaw),
  },
] as const;

function slugifyHeading(text: string, fallbackIndex: number): string {
  const ascii = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii ? `doc-sec-${ascii.slice(0, 48)}` : `doc-sec-${fallbackIndex}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseMarkdownBlocks(markdown: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly sections: readonly DocSectionAnchor[];
} {
  const lines = sanitizeRawMarkdown(markdown).split('\n');
  const blocks: MarkdownBlock[] = [];
  const sections: DocSectionAnchor[] = [];
  const usedIds = new Map<string, number>();

  const nextAnchorId = (text: string, idx: number): string => {
    const base = slugifyHeading(text, idx);
    const seen = usedIds.get(base) ?? 0;
    usedIds.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen + 1}`;
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([A-Za-z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ kind: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = nextAnchorId(text, i);
      blocks.push({ kind: 'heading', level, id, text });
      if (level === 2 || level === 3) {
        const tocLabel = text.replace(/`/g, '').replace(/\*\*/g, '');
        sections.push({ id, level, text: tocLabel });
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'blockquote', lines: qLines });
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (/^[-*]\s+/.test(curTrim)) {
          items.push(curTrim.replace(/^[-*]\s+/, ''));
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(cur)) {
          items.push(curTrim.replace(/^[-*]\s+/, ''));
          i += 1;
        } else if (/^\s{2,}\S/.test(cur) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${curTrim}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (/^\d+\.\s+/.test(curTrim)) {
          items.push(curTrim.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(cur) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} — ${curTrim.replace(/^[-*]\s+/, '')}`;
          i += 1;
        } else if (/^\s{2,}\S/.test(cur) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${curTrim}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    // Paragraph (join contiguous plain text lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^#{1,4}\s+/.test(next) ||
        /^```/.test(next) ||
        /^(-{3,}|\*{3,})$/.test(next) ||
        next.startsWith('>') ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ kind: 'paragraph', text: paraLines.join(' ') });
  }

  return { blocks, sections };
}
