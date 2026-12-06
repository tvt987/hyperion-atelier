import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Locale } from '../i18n/translations';
import '../styles/projectDocs.css';

export interface ProjectDocEntry {
  readonly id: 'overview' | 'user-guide' | 'tech-architecture' | 'engineering-skills';
  readonly indexLabel: string;
  readonly filename: string;
  readonly tabVi: string;
  readonly tabEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    indexLabel: '01',
    filename: 'docs/01-project-overview.md',
    tabVi: 'Tổng Quan',
    tabEn: 'Overview',
    subtitleVi: 'Mục tiêu & Thế giới sống',
    subtitleEn: 'Domain & Living World',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    indexLabel: '02',
    filename: 'docs/02-user-guide.md',
    tabVi: 'Hướng Dẫn',
    tabEn: 'User Guide',
    subtitleVi: 'Thao tác 3D & 4 Pha',
    subtitleEn: '3D Controls & 4 Phases',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    indexLabel: '03',
    filename: 'docs/03-tech-architecture.md',
    tabVi: 'Công Nghệ',
    tabEn: 'Tech Stack',
    subtitleVi: 'GLSL, 60 FPS & OWASP',
    subtitleEn: 'GLSL, 60 FPS & OWASP',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    indexLabel: '04',
    filename: 'docs/04-engineering-skills.md',
    tabVi: 'Kỹ Năng',
    tabEn: 'Skills Matrix',
    subtitleVi: 'Hồ sơ năng lực Architect',
    subtitleEn: 'Solution Architect Matrix',
    content: skillsDoc,
  },
];

export interface DocHeadingItem {
  readonly id: string;
  readonly level: 1 | 2 | 3 | 4;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'ul'; readonly items: readonly string[] }
  | { readonly type: 'ol'; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> }
  | { readonly type: 'quote'; readonly text: string }
  | { readonly type: 'hr' };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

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
    if (/^(?:-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = `pdocs-sec-${headingCounter}`;
      headingCounter += 1;
      blocks.push({ type: 'heading', level, id, text });
      i += 1;
      continue;
    }

    // GFM pipe table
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

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push({ type: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        cur.length === 0 ||
        cur.startsWith('```') ||
        cur.startsWith('> ') ||
        /^#{1,4}\s+/.test(cur) ||
        /^(?:-{3,}|\*{3,})$/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

export function extractDocHeadings(blocks: readonly MarkdownBlock[]): DocHeadingItem[] {
  const headings: DocHeadingItem[] = [];
  for (const block of blocks) {
    if (block.type === 'heading' && (block.level === 2 || block.level === 3)) {
      const cleanText = block.text.replace(/`/g, '').replace(/\*\*/g, '');
      headings.push({ id: block.id, level: block.level, text: cleanText });
    }
  }
  return headings;
}

const INLINE_TOKEN_SOURCE =
  '(`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*|\\[[^\\]]+\\]\\([^)]+\\))';

function isSafeHref(href: string): boolean {
  return href.startsWith('https://') || href.startsWith('http://') || href.startsWith('#');
}

export function renderInline(text: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  if (depth > 3) return [text];
  const nodes: React.ReactNode[] = [];
  const rx = new RegExp(INLINE_TOKEN_SOURCE, 'g');
  let lastIdx = 0;
  let tokenIdx = 0;

  let match: RegExpExecArray | null = rx.exec(text);
  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx}`;
    tokenIdx += 1;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="pdocs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key}>{renderInline(token.slice(2, -2), `${key}-b`, depth + 1)}</strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const isExternal = linkMatch[2].startsWith('http');
        nodes.push(
          <a
            key={key}
            className="pdocs-link"
            href={linkMatch[2]}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
    match = rx.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly onClose: () => void;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({ open, locale, onClose }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);
  const headings = useMemo(() => extractDocHeadings(blocks), [blocks]);

  // Pause background WebGL stage cleanly while Docs Reader is open (0% GPU burn)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: open } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, [open]);

  // Escape key close handler
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const handleSelectTab = useCallback((idx: number) => {
    setActiveIndex(idx);
    setCopied(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, []);

  const handleJumpToSection = useCallback((sectionId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ block: 'start' });
    }
  }, []);

  const handleCopyMarkdown = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(activeDoc.content).then(() => {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    });
  }, [activeDoc.content]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const isVi = locale === 'vi';
  const modalNode = (
    <div
      className="pdocs-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="pdocs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? 'Hồ sơ Tài liệu Dự án QuakeSeismic' : 'QuakeSeismic Engineering Dossier'}
        data-testid="project-docs-drawer"
      >
        <header className="pdocs-header">
          <div className="pdocs-brand">
            <span className="pdocs-brand-tag">ENGINEERING DOSSIER</span>
            <h2 className="pdocs-header-title">
              {isVi
                ? 'QuakeSeismic Twin - Tài Liệu Kỹ Thuật & Hướng Dẫn'
                : 'QuakeSeismic Twin - Technical Documentation & Architecture'}
            </h2>
          </div>

          <div className="pdocs-header-actions">
            <button
              type="button"
              className={`pdocs-action-btn ${copied ? 'copied' : ''}`}
              data-testid="project-docs-copy"
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? 'Đã sao chép .md'
                  : 'Copied .md'
                : isVi
                  ? 'Sao chép Markdown'
                  : 'Copy Markdown'}
            </button>
            <button
              type="button"
              className="pdocs-close-btn"
              data-testid="project-docs-close"
              onClick={onClose}
              aria-label={isVi ? 'Đóng tài liệu' : 'Close documentation'}
            >
              ESC
            </button>
          </div>
        </header>

        <nav
          className="pdocs-tabs-bar"
          role="tablist"
          aria-label={isVi ? 'Danh mục tài liệu dự án' : 'Project documentation sections'}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`project-docs-tab-${idx}`}
                className={`pdocs-tab-btn ${selected ? 'active' : ''}`}
                onClick={() => handleSelectTab(idx)}
              >
                <span className="pdocs-tab-num">{doc.indexLabel}</span>
                <span className="pdocs-tab-copy">
                  <span className="pdocs-tab-label">{isVi ? doc.tabVi : doc.tabEn}</span>
                  <span className="pdocs-tab-sub">{isVi ? doc.subtitleVi : doc.subtitleEn}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="pdocs-body">
          <aside className="pdocs-toc" aria-label={isVi ? 'Mục lục nhanh' : 'Quick section jump'}>
            <div className="pdocs-toc-head">
              {isVi ? 'Mục lục nhanh' : 'Quick Section Jump'}
            </div>
            <div className="pdocs-toc-list">
              {headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`pdocs-toc-btn level-${h.level}`}
                  onClick={() => handleJumpToSection(h.id)}
                >
                  {h.text}
                </button>
              ))}
            </div>
            <div className="pdocs-file-meta">
              <span>{activeDoc.filename}</span>
              <span>{`${activeDoc.content.length.toLocaleString()} chars | Pure JSX`}</span>
            </div>
          </aside>

          <div className="pdocs-article-scroll" ref={scrollContainerRef}>
            <article className="pdocs-article">
              {blocks.map((block, bIdx) => {
                const bKey = `${activeDoc.id}-b-${bIdx}`;
                switch (block.type) {
                  case 'heading': {
                    if (block.level === 1) {
                      return (
                        <h1 key={bKey} id={block.id}>
                          {renderInline(block.text, bKey)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2 key={bKey} id={block.id}>
                          {renderInline(block.text, bKey)}
                        </h2>
                      );
                    }
                    if (block.level === 3) {
                      return (
                        <h3 key={bKey} id={block.id}>
                          {renderInline(block.text, bKey)}
                        </h3>
                      );
                    }
                    return (
                      <h4 key={bKey} id={block.id}>
                        {renderInline(block.text, bKey)}
                      </h4>
                    );
                  }
                  case 'paragraph':
                    return <p key={bKey}>{renderInline(block.text, bKey)}</p>;
                  case 'code':
                    return (
                      <div key={bKey} className="pdocs-code-wrap">
                        {block.lang && <div className="pdocs-code-lang">{block.lang}</div>}
                        <pre className="pdocs-code-block">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );
                  case 'ul':
                    return (
                      <ul key={bKey}>
                        {block.items.map((item, liIdx) => (
                          <li key={`${bKey}-li-${liIdx}`}>
                            {renderInline(item, `${bKey}-li-${liIdx}`)}
                          </li>
                        ))}
                      </ul>
                    );
                  case 'ol':
                    return (
                      <ol key={bKey}>
                        {block.items.map((item, liIdx) => (
                          <li key={`${bKey}-ol-${liIdx}`}>
                            {renderInline(item, `${bKey}-ol-${liIdx}`)}
                          </li>
                        ))}
                      </ol>
                    );
                  case 'table':
                    return (
                      <div key={bKey} className="pdocs-table-wrap">
                        <table className="pdocs-table">
                          <thead>
                            <tr>
                              {block.headers.map((head, hIdx) => (
                                <th key={`${bKey}-th-${hIdx}`}>
                                  {renderInline(head, `${bKey}-th-${hIdx}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((row, rIdx) => (
                              <tr key={`${bKey}-tr-${rIdx}`}>
                                {row.map((cell, cIdx) => (
                                  <td key={`${bKey}-td-${rIdx}-${cIdx}`}>
                                    {renderInline(cell, `${bKey}-td-${rIdx}-${cIdx}`)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  case 'quote':
                    return (
                      <blockquote key={bKey} className="pdocs-quote">
                        {renderInline(block.text, bKey)}
                      </blockquote>
                    );
                  case 'hr':
                    return <hr key={bKey} className="pdocs-hr" />;
                }
              })}
            </article>
          </div>
        </div>
      </section>
    </div>
  );

  return createPortal(modalNode, document.body);
};

export default ProjectDocsDrawer;
