import overviewMd from '../../docs/01-project-overview.md?raw';
import userGuideMd from '../../docs/02-user-guide.md?raw';
import techArchMd from '../../docs/03-tech-architecture.md?raw';
import skillsMd from '../../docs/04-engineering-skills.md?raw';

export interface ProjectDocTab {
  readonly id: 'overview' | 'user-guide' | 'tech-architecture' | 'engineering-skills';
  readonly index: 0 | 1 | 2 | 3;
  readonly filename: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocTab[] = [
  {
    id: 'overview',
    index: 0,
    filename: 'docs/01-project-overview.md',
    labelVi: '01 Tổng Quan',
    labelEn: '01 Overview',
    content: overviewMd,
  },
  {
    id: 'user-guide',
    index: 1,
    filename: 'docs/02-user-guide.md',
    labelVi: '02 Hướng Dẫn',
    labelEn: '02 User Guide',
    content: userGuideMd,
  },
  {
    id: 'tech-architecture',
    index: 2,
    filename: 'docs/03-tech-architecture.md',
    labelVi: '03 Công Nghệ',
    labelEn: '03 Tech & Arch',
    content: techArchMd,
  },
  {
    id: 'engineering-skills',
    index: 3,
    filename: 'docs/04-engineering-skills.md',
    labelVi: '04 Kỹ Năng',
    labelEn: '04 Skills',
    content: skillsMd,
  },
] as const;

export interface DocHeadingItem {
  readonly id: string;
  readonly level: 1 | 2 | 3 | 4;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'list'; readonly ordered: boolean; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> }
  | { readonly type: 'hr' };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseMarkdownBlocks(raw: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly headings: readonly DocHeadingItem[];
} {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const headings: DocHeadingItem[] = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings # .. ####
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = `pdocs-sec-${headingCounter}`;
      headingCounter += 1;
      headings.push({ id, level, text });
      blocks.push({ type: 'heading', level, id, text });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        const cleaned = lines[i].trim().replace(/^>\s?/, '');
        if (cleaned.length > 0) quoteLines.push(cleaned);
        i += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({ type: 'blockquote', lines: quoteLines });
      }
      continue;
    }

    // GFM Pipe Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^[-*]\s+/.test(cur)) {
          items.push(cur.replace(/^[-*]\s+/, ''));
          i += 1;
        } else if (cur.length > 0 && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^\d+\.\s+/.test(cur)) {
          items.push(cur.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (cur.length > 0 && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        cur.length === 0 ||
        cur.startsWith('```') ||
        cur.startsWith('>') ||
        /^(#{1,4})\s+/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^-{3,}$/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return { blocks, headings };
}
