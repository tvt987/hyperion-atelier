import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Language } from '../engine/types';

export interface ProjectDocEntry {
  readonly id: string;
  readonly index: number;
  readonly code: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly filename: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'project-overview',
    index: 0,
    code: '01',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    titleVi: 'Tổng Quan Dự Án',
    titleEn: 'Project Overview',
    filename: 'docs/01-project-overview.md',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    index: 1,
    code: '02',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    titleVi: 'Hướng Dẫn Sử Dụng',
    titleEn: 'User Guide',
    filename: 'docs/02-user-guide.md',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    index: 2,
    code: '03',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Tech & Arch',
    titleVi: 'Công Nghệ Bên Trong',
    titleEn: 'Tech Stack & Architecture',
    filename: 'docs/03-tech-architecture.md',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    index: 3,
    code: '04',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills',
    titleVi: 'Kỹ Năng Kỹ Thuật',
    titleEn: 'Engineering Skills Matrix',
    filename: 'docs/04-engineering-skills.md',
    content: skillsDoc,
  },
] as const;

export interface DocHeadingItem {
  readonly id: string;
  readonly level: number;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: number; readonly id: string; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'list'; readonly ordered: boolean; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly type: 'hr' };

function stripBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `doc-sec-${idx}-${base || 'section'}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseMarkdownDocument(rawMarkdown: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly headings: readonly DocHeadingItem[];
} {
  const lines = stripBom(rawMarkdown).replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const headings: DocHeadingItem[] = [];
  let i = 0;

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
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // ATX Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, headings.length);
      headings.push({ id, level, text });
      blocks.push({ type: 'heading', level, id, text });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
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
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join wrapped text lines until blank line or structural delimiter)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        next.length === 0 ||
        next.startsWith('```') ||
        next.startsWith('#') ||
        next.startsWith('>') ||
        /^([-*_])\1{2,}$/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return { blocks, headings };
}

function isSafeHref(href: string): boolean {
  const lower = href.trim().toLowerCase();
  return lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('#');
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let tokenIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const k = `${keyPrefix}-${tokenIdx}`;
    tokenIdx += 1;

    if (match[1] !== undefined) {
      nodes.push(
        <code key={k} className="docs-inline-code">
          {match[1]}
        </code>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(
        <strong key={k} className="docs-strong">
          {renderInlineMarkdown(match[2], `${k}-b`)}
        </strong>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <em key={k} className="docs-em">
          {match[3]}
        </em>,
      );
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const label = match[4];
      const href = match[5];
      if (isSafeHref(href)) {
        nodes.push(
          <a
            key={k}
            href={href}
            className="docs-link"
            target={href.startsWith('#') ? undefined : '_blank'}
            rel={href.startsWith('#') ? undefined : 'noopener noreferrer'}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(label);
      }
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly lang: Language;
  readonly onClose: () => void;
}

export default function ProjectDocsDrawer({
  isOpen,
  lang,
  onClose,
}: ProjectDocsDrawerProps) {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const articleRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTab] ?? PROJECT_DOCS[0];
  const parsed = useMemo(() => parseMarkdownDocument(activeDoc.content), [activeDoc.content]);
  const tocHeadings = useMemo(
    () => parsed.headings.filter((h) => h.level === 2 || h.level === 3),
    [parsed.headings],
  );

  // Pause background 3D WebGL stage while reading documentation (0% GPU burn)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
      );
    };
  }, [isOpen]);

  // Close drawer cleanly on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Reset scroll position when switching document tabs
  useEffect(() => {
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTab]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(stripBom(activeDoc.content));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (sectionId: string) => {
    const container = articleRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return createPortal(
    <div
      className="docs-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="docs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'vi' ? 'Tài Liệu Kỹ Thuật Dự Án' : 'Project Engineering Documentation'}
        data-testid="project-docs-drawer"
      >
        <header className="docs-modal-header">
          <div className="docs-header-title-wrap">
            <span className="docs-kicker">STRATOS // ENGINEERING DOSSIER</span>
            <h2 className="docs-modal-title">
              {lang === 'vi' ? activeDoc.titleVi : activeDoc.titleEn}
            </h2>
            <span className="docs-file-pill">{activeDoc.filename}</span>
          </div>

          <div className="docs-header-actions">
            <button
              type="button"
              className={`docs-action-btn ${copied ? 'copied' : ''}`}
              onClick={() => void handleCopyMarkdown()}
            >
              {copied
                ? lang === 'vi'
                  ? 'Đã sao chép'
                  : 'Copied MD'
                : lang === 'vi'
                  ? 'Sao chép Markdown'
                  : 'Copy Markdown'}
            </button>
            <button
              type="button"
              className="docs-close-btn"
              onClick={onClose}
              aria-label={lang === 'vi' ? 'Đóng tài liệu' : 'Close documentation'}
            >
              ESC
            </button>
          </div>
        </header>

        <nav className="docs-tab-strip" role="tablist" aria-label="Documentation Sections">
          {PROJECT_DOCS.map((doc) => {
            const isSelected = doc.index === activeTab;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${doc.index}`}
                className={`docs-tab-btn ${isSelected ? 'active' : ''}`}
                onClick={() => setActiveTab(doc.index)}
              >
                {lang === 'vi' ? doc.tabLabelVi : doc.tabLabelEn}
              </button>
            );
          })}
        </nav>

        <div className="docs-modal-body">
          <aside
            className="docs-toc-rail"
            aria-label={lang === 'vi' ? 'Mục lục nhanh' : 'Quick Section Jump'}
          >
            <div className="docs-toc-heading">
              {lang === 'vi' ? 'MỤC LỤC NHANH' : 'QUICK JUMP'}
            </div>
            <div className="docs-toc-list">
              {tocHeadings.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`docs-toc-link level-${item.level}`}
                  onClick={() => handleJumpToSection(item.id)}
                >
                  {item.text.replace(/`|\*\*/g, '')}
                </button>
              ))}
            </div>
          </aside>

          <article ref={articleRef} className="docs-article">
            {parsed.blocks.map((block, bIdx) => {
              const bKey = `blk-${activeDoc.id}-${bIdx}`;
              if (block.type === 'hr') {
                return <hr key={bKey} className="docs-hr" />;
              }
              if (block.type === 'heading') {
                if (block.level === 1) {
                  return (
                    <h1 key={bKey} id={block.id} className="docs-h1">
                      {renderInlineMarkdown(block.text, bKey)}
                    </h1>
                  );
                }
                if (block.level === 2) {
                  return (
                    <h2 key={bKey} id={block.id} className="docs-h2">
                      {renderInlineMarkdown(block.text, bKey)}
                    </h2>
                  );
                }
                if (block.level === 3) {
                  return (
                    <h3 key={bKey} id={block.id} className="docs-h3">
                      {renderInlineMarkdown(block.text, bKey)}
                    </h3>
                  );
                }
                return (
                  <h4 key={bKey} id={block.id} className="docs-h4">
                    {renderInlineMarkdown(block.text, bKey)}
                  </h4>
                );
              }
              if (block.type === 'paragraph') {
                return (
                  <p key={bKey} className="docs-p">
                    {renderInlineMarkdown(block.text, bKey)}
                  </p>
                );
              }
              if (block.type === 'blockquote') {
                return (
                  <blockquote key={bKey} className="docs-quote">
                    {block.lines.map((line, qIdx) => (
                      <div key={`${bKey}-q-${qIdx}`}>
                        {renderInlineMarkdown(line, `${bKey}-q-${qIdx}`)}
                      </div>
                    ))}
                  </blockquote>
                );
              }
              if (block.type === 'code') {
                return (
                  <div key={bKey} className="docs-code-wrap">
                    {block.lang && <span className="docs-code-lang">{block.lang}</span>}
                    <pre className="docs-code-pre">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }
              if (block.type === 'list') {
                if (block.ordered) {
                  return (
                    <ol key={bKey} className="docs-list ordered">
                      {block.items.map((item, liIdx) => (
                        <li key={`${bKey}-li-${liIdx}`}>
                          {renderInlineMarkdown(item, `${bKey}-li-${liIdx}`)}
                        </li>
                      ))}
                    </ol>
                  );
                }
                return (
                  <ul key={bKey} className="docs-list">
                    {block.items.map((item, liIdx) => (
                      <li key={`${bKey}-li-${liIdx}`}>
                        {renderInlineMarkdown(item, `${bKey}-li-${liIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              }
              return (
                <div key={bKey} className="docs-table-scroll">
                  <table className="docs-table">
                    <thead>
                      <tr>
                        {block.headers.map((head, hIdx) => (
                          <th key={`${bKey}-th-${hIdx}`}>
                            {renderInlineMarkdown(head, `${bKey}-th-${hIdx}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr key={`${bKey}-tr-${rIdx}`}>
                          {block.headers.map((_, cIdx) => (
                            <td key={`${bKey}-td-${rIdx}-${cIdx}`}>
                              {renderInlineMarkdown(row[cIdx] ?? '', `${bKey}-td-${rIdx}-${cIdx}`)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </article>
        </div>
      </section>
    </div>,
    document.body,
  );
}
