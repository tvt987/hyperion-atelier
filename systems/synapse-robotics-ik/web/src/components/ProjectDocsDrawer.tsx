import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchitectureDoc from '../../docs/03-tech-architecture.md?raw';
import engineeringSkillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { CleanroomLightingMode } from '../graphics/cleanroomWorkcellEngine';
import type { Locale } from '../i18n/translations';

export interface ProjectDocEntry {
  readonly id: 'overview' | 'user-guide' | 'tech-architecture' | 'engineering-skills';
  readonly code: '01' | '02' | '03' | '04';
  readonly filename: string;
  readonly tabVi: string;
  readonly tabEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    code: '01',
    filename: 'docs/01-project-overview.md',
    tabVi: '01 Tổng Quan',
    tabEn: '01 Overview',
    titleVi: 'Tổng Quan Dự Án',
    titleEn: 'Project Overview',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    code: '02',
    filename: 'docs/02-user-guide.md',
    tabVi: '02 Hướng Dẫn',
    tabEn: '02 User Guide',
    titleVi: 'Hướng Dẫn Sử Dụng',
    titleEn: 'Interactive User Guide',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    code: '03',
    filename: 'docs/03-tech-architecture.md',
    tabVi: '03 Công Nghệ',
    tabEn: '03 Tech Stack',
    titleVi: 'Công Nghệ Bên Trong',
    titleEn: 'Tech Stack & Architecture',
    content: techArchitectureDoc,
  },
  {
    id: 'engineering-skills',
    code: '04',
    filename: 'docs/04-engineering-skills.md',
    tabVi: '04 Kỹ Năng',
    tabEn: '04 Skills',
    titleVi: 'Kỹ Năng Kỹ Thuật Đã Dùng',
    titleEn: 'Engineering Skills Matrix',
    content: engineeringSkillsDoc,
  },
] as const;

export interface MarkdownSectionLink {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

type TextAlign = 'left' | 'center' | 'right';

export type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'ul'; readonly items: readonly string[] }
  | { readonly type: 'ol'; readonly items: readonly string[] }
  | {
      readonly type: 'table';
      readonly headers: readonly string[];
      readonly alignments: readonly TextAlign[];
      readonly rows: readonly (readonly string[])[];
    }
  | { readonly type: 'hr' };

export function slugifyHeading(raw: string, index: number): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii ? `sec-${ascii}-${index}` : `sec-heading-${index}`;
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

function parseAlignments(line: string): TextAlign[] {
  return splitTableRow(line).map((cell) => {
    const starts = cell.startsWith(':');
    const ends = cell.endsWith(':');
    if (starts && ends) return 'center';
    if (ends) return 'right';
    return 'left';
  });
}

export function parseMarkdownDocument(markdown: string): {
  blocks: MarkdownBlock[];
  sections: MarkdownSectionLink[];
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const sections: MarkdownSectionLink[] = [];
  let i = 0;
  let headingSeq = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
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
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, headingSeq++);
      blocks.push({ type: 'heading', level, id, text });
      if (level === 2) {
        sections.push({ id, text, level });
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
      blocks.push({ type: 'blockquote', lines: qLines });
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableRow(line);
      const alignments = parseAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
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
        } else if (cur && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ul', items });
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
        } else if (cur && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join contiguous plain text lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nextTrimmed = lines[i].trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith('#') ||
        nextTrimmed.startsWith('```') ||
        nextTrimmed.startsWith('>') ||
        /^[-*]\s+/.test(nextTrimmed) ||
        /^\d+\.\s+/.test(nextTrimmed) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed) ||
        (nextTrimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return { blocks, sections };
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRx = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRx.exec(text);
  let seq = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${seq++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="pdocs-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key}>
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const safeHref =
          href.startsWith('https://') || href.startsWith('http://') ? href : null;
        if (safeHref) {
          nodes.push(
            <a key={key} href={safeHref} target="_blank" rel="noopener noreferrer" className="pdocs-link">
              {label}
            </a>
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
    match = tokenRx.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly lightingMode: CleanroomLightingMode;
  readonly locale: Locale;
}

const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  open,
  onClose,
  lightingMode,
  locale,
}) => {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const articleRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTabIndex] ?? PROJECT_DOCS[0];
  const parsed = useMemo(() => parseMarkdownDocument(activeDoc.content), [activeDoc.content]);

  // Pause background 3D WebGL stage (0% GPU) while Engineering Dossier is open
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, [open]);

  // Close cleanly on Escape
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const handleSelectTab = useCallback((idx: number) => {
    setActiveTabIndex(idx);
    setCopied(false);
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
  }, []);

  const handleJumpSection = useCallback((sectionId: string) => {
    const container = articleRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      const top = Math.max(0, target.offsetTop - 16);
      container.scrollTo({ top, behavior: 'smooth' });
    }
  }, []);

  const handleCopyMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [activeDoc.content]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const isVi = locale === 'vi';
  const themeClass = lightingMode === 'nightshift' ? 'theme-night' : 'theme-daylight';

  const modalContent = (
    <div
      className={`pdocs-backdrop ${themeClass}`}
      role="presentation"
      onClick={onClose}
    >
      <div
        className="pdocs-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? 'Hồ Sơ Tài Liệu Kỹ Thuật Synapse Robotics' : 'Synapse Robotics Engineering Dossier'}
        data-testid="project-docs-drawer"
        onClick={(ev) => ev.stopPropagation()}
      >
        {/* Top Drawer Masthead */}
        <div className="pdocs-header">
          <div className="pdocs-header-brand">
            <div className="pdocs-brand-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 3.5h8.5L19 8v12.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-15A2 2 0 0 1 6 3.5Z"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M14 3.5V8h4.5M8.5 12h7M8.5 15.5h5" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="pdocs-header-titles">
              <div className="pdocs-eyebrow">
                <span>SYNAPSE ROBOTICS v4.0</span>
                <span className="pdocs-file-pill">{activeDoc.filename}</span>
              </div>
              <h2 className="pdocs-modal-title">
                {isVi
                  ? `Hồ Sơ Kỹ Thuật — ${activeDoc.titleVi}`
                  : `Engineering Dossier — ${activeDoc.titleEn}`}
              </h2>
            </div>
          </div>

          <div className="pdocs-header-actions">
            <button
              type="button"
              className={`pdocs-action-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopyMarkdown}
              data-testid="project-docs-copy"
            >
              {copied
                ? isVi
                  ? 'Đã Chép Markdown'
                  : 'Copied Markdown'
                : isVi
                  ? 'Sao Chép Markdown'
                  : 'Copy Markdown'}
            </button>
            <button
              type="button"
              className="pdocs-close-btn"
              onClick={onClose}
              aria-label={isVi ? 'Đóng tài liệu' : 'Close documentation'}
              data-testid="project-docs-close"
            >
              <span>{isVi ? 'Đóng' : 'Close'}</span>
              <kbd>Esc</kbd>
            </button>
          </div>
        </div>

        {/* 4 Standalone Document Tabs */}
        <div
          className="pdocs-tabbar"
          role="tablist"
          aria-label={isVi ? '4 Tài Liệu Dự Án' : '4 Project Documents'}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const isActive = idx === activeTabIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`pdocs-tab ${isActive ? 'active' : ''}`}
                onClick={() => handleSelectTab(idx)}
                data-testid={`project-docs-tab-${idx}`}
              >
                <span className="pdocs-tab-primary">{isVi ? doc.tabVi : doc.tabEn}</span>
                <span className="pdocs-tab-sub">{isVi ? doc.titleEn : doc.titleVi}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Section Jump Strip */}
        {parsed.sections.length > 0 && (
          <nav
            className="pdocs-jump-bar"
            aria-label={isVi ? 'Chuyển nhanh mục' : 'Quick section jump'}
          >
            <span className="pdocs-jump-label">{isVi ? 'Mục lục:' : 'Jump to:'}</span>
            <div className="pdocs-jump-pills">
              {parsed.sections.map((sec) => {
                const parts = sec.text.split(' / ');
                const numPrefix = /^(\d+\.\s*)/.exec(sec.text)?.[1] ?? '';
                const label =
                  parts.length >= 2
                    ? isVi
                      ? parts[0]
                      : `${numPrefix}${parts[1]}`
                    : sec.text;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    className="pdocs-jump-pill"
                    onClick={() => handleJumpSection(sec.id)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* Pure React JSX Markdown Article Body */}
        <div ref={articleRef} className="pdocs-scroll-body">
          <article className="pdocs-article">
            {parsed.blocks.map((block, bIdx) => {
              const key = `${activeDoc.id}-b-${bIdx}`;
              if (block.type === 'heading') {
                if (block.level === 1) {
                  return (
                    <h1 key={key} id={block.id} className="pdocs-h1">
                      {renderInlineMarkdown(block.text, key)}
                    </h1>
                  );
                }
                if (block.level === 2) {
                  return (
                    <h2 key={key} id={block.id} className="pdocs-h2">
                      {renderInlineMarkdown(block.text, key)}
                    </h2>
                  );
                }
                if (block.level === 3) {
                  return (
                    <h3 key={key} id={block.id} className="pdocs-h3">
                      {renderInlineMarkdown(block.text, key)}
                    </h3>
                  );
                }
                return (
                  <h4 key={key} id={block.id} className="pdocs-h4">
                    {renderInlineMarkdown(block.text, key)}
                  </h4>
                );
              }

              if (block.type === 'hr') {
                return <hr key={key} className="pdocs-hr" />;
              }

              if (block.type === 'blockquote') {
                return (
                  <blockquote key={key} className="pdocs-quote">
                    {block.lines.map((line, qIdx) => (
                      <p key={`${key}-q-${qIdx}`}>{renderInlineMarkdown(line, `${key}-q-${qIdx}`)}</p>
                    ))}
                  </blockquote>
                );
              }

              if (block.type === 'code') {
                return (
                  <div key={key} className="pdocs-code-wrap">
                    {block.lang && <div className="pdocs-code-lang">{block.lang}</div>}
                    <pre className="pdocs-pre">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }

              if (block.type === 'ul') {
                return (
                  <ul key={key} className="pdocs-list">
                    {block.items.map((item, liIdx) => (
                      <li key={`${key}-li-${liIdx}`}>
                        {renderInlineMarkdown(item, `${key}-li-${liIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              }

              if (block.type === 'ol') {
                return (
                  <ol key={key} className="pdocs-list pdocs-olist">
                    {block.items.map((item, liIdx) => (
                      <li key={`${key}-oi-${liIdx}`}>
                        {renderInlineMarkdown(item, `${key}-oi-${liIdx}`)}
                      </li>
                    ))}
                  </ol>
                );
              }

              if (block.type === 'table') {
                return (
                  <div key={key} className="pdocs-table-wrap">
                    <table className="pdocs-table">
                      <thead>
                        <tr>
                          {block.headers.map((head, cIdx) => (
                            <th
                              key={`${key}-th-${cIdx}`}
                              style={{ textAlign: block.alignments[cIdx] ?? 'left' }}
                            >
                              {renderInlineMarkdown(head, `${key}-th-${cIdx}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={`${key}-tr-${rIdx}`}>
                            {block.headers.map((_, cIdx) => (
                              <td
                                key={`${key}-td-${rIdx}-${cIdx}`}
                                style={{ textAlign: block.alignments[cIdx] ?? 'left' }}
                              >
                                {renderInlineMarkdown(row[cIdx] ?? '', `${key}-td-${rIdx}-${cIdx}`)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }

              return (
                <p key={key} className="pdocs-p">
                  {renderInlineMarkdown(block.text, key)}
                </p>
              );
            })}
          </article>
        </div>

        {/* Footer Status Strip */}
        <div className="pdocs-footer">
          <span>
            {isVi
              ? 'WebGL 3D nền đang tạm dừng (0% GPU) trong lúc đọc tài liệu'
              : 'Background 3D WebGL paused (0% GPU) while reading dossier'}
          </span>
          <span className="pdocs-footer-meta">
            {activeDoc.code} / 04 | {activeDoc.content.length.toLocaleString()} chars
          </span>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default ProjectDocsDrawer;
