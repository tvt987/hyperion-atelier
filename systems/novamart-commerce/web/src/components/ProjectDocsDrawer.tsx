import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Lang } from '../engine/types';

export interface ProjectDocTab {
  readonly id: string;
  readonly filename: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocTab[] = [
  {
    id: 'overview',
    filename: 'docs/01-project-overview.md',
    labelVi: '01 Tổng Quan',
    labelEn: '01 Overview',
    content: overviewDoc,
  },
  {
    id: 'guide',
    filename: 'docs/02-user-guide.md',
    labelVi: '02 Hướng Dẫn',
    labelEn: '02 User Guide',
    content: userGuideDoc,
  },
  {
    id: 'architecture',
    filename: 'docs/03-tech-architecture.md',
    labelVi: '03 Công Nghệ',
    labelEn: '03 Tech & Arch',
    content: techArchDoc,
  },
  {
    id: 'skills',
    filename: 'docs/04-engineering-skills.md',
    labelVi: '04 Kỹ Năng',
    labelEn: '04 Skills',
    content: skillsDoc,
  },
];

interface TocSection {
  readonly id: string;
  readonly text: string;
}

type MdBlock =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'blockquote'; readonly lines: readonly string[] }
  | { readonly kind: 'code'; readonly language: string; readonly code: string }
  | { readonly kind: 'hr' }
  | { readonly kind: 'ul'; readonly items: readonly { readonly text: string; readonly nested: boolean }[] }
  | { readonly kind: 'ol'; readonly items: readonly { readonly text: string; readonly subItems: readonly string[] }[] }
  | { readonly kind: 'table'; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] };

function slugifyHeading(raw: string, index: number): string {
  const base = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `doc-sec-${index}-${base || 'section'}`;
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseMarkdown(rawInput: string): { blocks: readonly MdBlock[]; toc: readonly TocSection[] } {
  const normalized = rawInput.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MdBlock[] = [];
  const toc: TocSection[] = [];
  let i = 0;
  let headingIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ kind: 'code', language: lang, code: codeLines.join('\n') });
      continue;
    }

    if (/^(---|\*\*\*|___)\s*$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingIdx += 1;
      const id = slugifyHeading(text, headingIdx);
      blocks.push({ kind: 'heading', level, id, text });
      if (level === 2) {
        const cleanTocLabel = text.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
        toc.push({ id, text: cleanTocLabel });
      }
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'blockquote', lines: qLines });
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrim = lines[i].trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        rows.push(splitTableCells(rowTrim));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: { text: string; subItems: string[] }[] = [];
      while (i < lines.length) {
        const curRaw = lines[i];
        const curTrim = curRaw.trim();
        const olMatch = /^\d+\.\s+(.+)$/.exec(curTrim);
        if (olMatch) {
          items.push({ text: olMatch[1], subItems: [] });
          i += 1;
          continue;
        }
        const subBullet = /^\s+[-*]\s+(.+)$/.exec(curRaw);
        if (subBullet && items.length > 0) {
          items[items.length - 1].subItems.push(subBullet[1]);
          i += 1;
          continue;
        }
        break;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length) {
        const curRaw = lines[i];
        const ulMatch = /^(\s*)[-*]\s+(.+)$/.exec(curRaw);
        if (!ulMatch) break;
        items.push({ text: ulMatch[2], nested: ulMatch[1].length >= 2 });
        i += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^```/.test(curTrim) ||
        /^(---|\*\*\*|___)\s*$/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return { blocks, toc };
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('#');
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const inlinePattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = inlinePattern.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const k = `${keyPrefix}-${partIdx}`;
    partIdx += 1;

    if (match[1] !== undefined) {
      nodes.push(
        <code key={k} className="nm-md-inline-code">
          {match[1]}
        </code>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(<strong key={k}>{renderInline(match[2], `${k}-b`)}</strong>);
    } else if (match[3] !== undefined) {
      nodes.push(<em key={k}>{match[3]}</em>);
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const label = match[4];
      const href = match[5].trim();
      if (isSafeHref(href)) {
        const external = /^https?:\/\//i.test(href);
        nodes.push(
          <a
            key={k}
            href={href}
            className="nm-md-link"
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(<span key={k}>{label}</span>);
      }
    }

    lastIndex = match.index + match[0].length;
    match = inlinePattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderBlock(block: MdBlock, idx: number): ReactNode {
  const k = `blk-${idx}`;
  switch (block.kind) {
    case 'heading': {
      const children = renderInline(block.text, k);
      if (block.level === 1) return <h1 key={k} id={block.id} className="nm-md-h1">{children}</h1>;
      if (block.level === 2) return <h2 key={k} id={block.id} className="nm-md-h2">{children}</h2>;
      if (block.level === 3) return <h3 key={k} id={block.id} className="nm-md-h3">{children}</h3>;
      return <h4 key={k} id={block.id} className="nm-md-h4">{children}</h4>;
    }
    case 'paragraph':
      return <p key={k} className="nm-md-p">{renderInline(block.text, k)}</p>;
    case 'blockquote':
      return (
        <blockquote key={k} className="nm-md-quote">
          {block.lines.map((line, li) => (
            <p key={`${k}-q-${li}`}>{renderInline(line, `${k}-q-${li}`)}</p>
          ))}
        </blockquote>
      );
    case 'code':
      return (
        <div key={k} className="nm-md-codewrap">
          <div className="nm-md-codebar">{block.language.toUpperCase()}</div>
          <pre className="nm-md-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case 'hr':
      return <hr key={k} className="nm-md-hr" />;
    case 'ul':
      return (
        <ul key={k} className="nm-md-ul">
          {block.items.map((item, li) => (
            <li key={`${k}-li-${li}`} className={item.nested ? 'nm-md-li-nested' : undefined}>
              {renderInline(item.text, `${k}-li-${li}`)}
            </li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={k} className="nm-md-ol">
          {block.items.map((item, li) => (
            <li key={`${k}-oi-${li}`}>
              <div>{renderInline(item.text, `${k}-oi-${li}`)}</div>
              {item.subItems.length > 0 && (
                <ul className="nm-md-sub-ul">
                  {item.subItems.map((sub, si) => (
                    <li key={`${k}-oi-${li}-sub-${si}`}>{renderInline(sub, `${k}-oi-${li}-sub-${si}`)}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <div key={k} className="nm-md-table-scroll">
          <table className="nm-md-table">
            <thead>
              <tr>
                {block.headers.map((h, hi) => (
                  <th key={`${k}-th-${hi}`}>{renderInline(h, `${k}-th-${hi}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={`${k}-tr-${ri}`}>
                  {block.headers.map((_h, ci) => (
                    <td key={`${k}-td-${ri}-${ci}`}>{renderInline(row[ci] ?? '', `${k}-td-${ri}-${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export interface ProjectDocsDrawerProps {
  readonly lang?: Lang;
  readonly onOpenChange?: (open: boolean) => void;
}

export function ProjectDocsDrawer({ lang = 'vi', onOpenChange }: ProjectDocsDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const didMountRef = useRef(false);
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIdx] ?? PROJECT_DOCS[0];

  const parsed = useMemo(() => parseMarkdown(activeDoc.content), [activeDoc.content]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }));
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (scrollPaneRef.current) {
      scrollPaneRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIdx]);

  const handleCopyMarkdown = () => {
    navigator.clipboard?.writeText(activeDoc.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleJumpSection = (secId: string) => {
    const container = scrollPaneRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`#${CSS.escape(secId)}`);
    if (el) {
      container.scrollTo({ top: Math.max(0, el.offsetTop - 16), behavior: 'smooth' });
    }
  };

  return (
    <Fragment>
      <button
        type="button"
        className="nm-docs-launcher"
        data-testid="project-docs-launcher"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M2.5 3.2A1.2 1.2 0 0 1 3.7 2h3.6A2.2 2.2 0 0 1 9.5 4.2v9.3a1.6 1.6 0 0 0-1.6-1.3H3.7a1.2 1.2 0 0 1-1.2-1.2V3.2Z" />
          <path d="M13.5 3.2A1.2 1.2 0 0 0 12.3 2H8.7a2.2 2.2 0 0 0-2.2 2.2v9.3a1.6 1.6 0 0 1 1.6-1.3h4.2a1.2 1.2 0 0 0 1.2-1.2V3.2Z" />
        </svg>
        <span>{lang === 'vi' ? 'Tài Liệu & Công Nghệ' : 'Docs & Tech'}</span>
      </button>

      {isOpen &&
        createPortal(
          <div
            className="nm-docs-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsOpen(false);
            }}
          >
            <section
              className="nm-docs-modal"
              data-testid="project-docs-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="NovaMart Engineering Documentation Dossier"
            >
              <div className="nm-docs-header">
                <div className="nm-docs-brand">
                  <span className="nm-docs-badge">DOSSIER</span>
                  <div>
                    <h2 className="nm-docs-title">
                      {lang === 'vi'
                        ? 'Hồ Sơ Kỹ Thuật & Hướng Dẫn NovaMart Live v4.0'
                        : 'NovaMart Live v4.0 — Engineering Dossier'}
                    </h2>
                    <div className="nm-docs-file-path">{activeDoc.filename}</div>
                  </div>
                </div>
                <div className="nm-docs-header-actions">
                  <button type="button" className="nm-docs-action-btn" onClick={handleCopyMarkdown}>
                    {copied
                      ? lang === 'vi'
                        ? 'Đã sao chép'
                        : 'Copied'
                      : lang === 'vi'
                        ? 'Sao chép MD'
                        : 'Copy Markdown'}
                  </button>
                  <button
                    type="button"
                    className="nm-docs-close-btn"
                    onClick={() => setIsOpen(false)}
                    aria-label={lang === 'vi' ? 'Đóng tài liệu' : 'Close documentation'}
                  >
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="nm-docs-tabs" role="tablist" aria-label="Documentation files">
                {PROJECT_DOCS.map((doc, idx) => (
                  <button
                    key={doc.id}
                    type="button"
                    role="tab"
                    aria-selected={activeIdx === idx}
                    data-testid={`project-docs-tab-${idx}`}
                    className={`nm-docs-tab ${activeIdx === idx ? 'active' : ''}`}
                    onClick={() => setActiveIdx(idx)}
                  >
                    {lang === 'vi' ? doc.labelVi : doc.labelEn}
                  </button>
                ))}
              </div>

              <div className="nm-docs-body">
                {parsed.toc.length > 0 && (
                  <aside className="nm-docs-toc" aria-label="Quick section jump">
                    <div className="nm-docs-toc-label">
                      {lang === 'vi' ? 'MỤC LỤC NHANH' : 'SECTIONS'}
                    </div>
                    <div className="nm-docs-toc-list">
                      {parsed.toc.map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          className="nm-docs-toc-item"
                          onClick={() => handleJumpSection(sec.id)}
                        >
                          {sec.text}
                        </button>
                      ))}
                    </div>
                  </aside>
                )}

                <article ref={scrollPaneRef} className="nm-docs-content">
                  {parsed.blocks.map((block, idx) => renderBlock(block, idx))}
                </article>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </Fragment>
  );
}

export default ProjectDocsDrawer;
