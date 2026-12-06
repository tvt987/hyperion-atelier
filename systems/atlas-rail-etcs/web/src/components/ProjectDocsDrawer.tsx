import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  parseMarkdownBlocks,
  PROJECT_DOCS,
  type MarkdownBlock,
} from '../docs/projectDocsData';
import type { Locale } from '../engine/types';

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly locale: Locale;
  readonly onClose: () => void;
}

const INLINE_TOKEN_PATTERN =
  '(`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*]+\\*|\\[[^\\]]+\\]\\(https?:\\/\\/[^)\\s]+\\))';

export function renderInlineMarkdown(text: string, keyPrefix: string, depth = 0): ReactNode[] {
  if (depth > 3) {
    return [text];
  }
  const inlineRe = new RegExp(INLINE_TOKEN_PATTERN, 'g');
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;

  let match = inlineRe.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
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
        <strong key={key} className="pdocs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`, depth + 1)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="pdocs-em">
          {renderInlineMarkdown(token.slice(1, -1), `${key}-i`, depth + 1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="pdocs-link"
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

    lastIndex = match.index + token.length;
    match = inlineRe.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderMarkdownBlock(block: MarkdownBlock, idx: number): ReactNode {
  const key = `blk-${idx}`;
  switch (block.type) {
    case 'heading': {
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

    case 'paragraph':
      return (
        <p key={key} className="pdocs-p">
          {renderInlineMarkdown(block.text, key)}
        </p>
      );

    case 'blockquote':
      return (
        <blockquote key={key} className="pdocs-quote">
          {block.lines.map((line, lIdx) => (
            <p key={`${key}-q-${lIdx}`} className="pdocs-quote-line">
              {renderInlineMarkdown(line, `${key}-q-${lIdx}`)}
            </p>
          ))}
        </blockquote>
      );

    case 'code':
      return (
        <div key={key} className="pdocs-code-wrap">
          {block.lang && <div className="pdocs-code-lang">{block.lang}</div>}
          <pre className="pdocs-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );

    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag key={key} className={block.ordered ? 'pdocs-ol' : 'pdocs-ul'}>
          {block.items.map((item, iIdx) => (
            <li key={`${key}-li-${iIdx}`} className="pdocs-li">
              {renderInlineMarkdown(item, `${key}-li-${iIdx}`)}
            </li>
          ))}
        </ListTag>
      );
    }

    case 'table':
      return (
        <div key={key} className="pdocs-table-scroll">
          <table className="pdocs-table">
            <thead>
              <tr>
                {block.headers.map((head, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>
                    {renderInlineMarkdown(head, `${key}-th-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInlineMarkdown(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'hr':
      return <hr key={key} className="pdocs-hr" />;
  }
}

export default function ProjectDocsDrawer({
  isOpen,
  locale,
  onClose,
}: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const parsed = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content],
  );

  const sectionJumpHeadings = useMemo(
    () => parsed.headings.filter((h) => h.level === 2 || h.level === 3),
    [parsed.headings],
  );

  // Pause background WebGL stage so GPU usage drops to 0% while reading docs
  useEffect(() => {
    if (!isOpen) return undefined;
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
      );
    };
  }, [isOpen]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  // Reset scroll top when switching between the 4 docs
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex]);

  const handleCopyMarkdown = useCallback(() => {
    const content = activeDoc.content;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(content).then(
        () => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        },
        () => {
          setCopied(false);
        },
      );
    }
  }, [activeDoc.content]);

  const handleJumpToSection = useCallback((sectionId: string) => {
    const container = scrollBodyRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const isVi = locale === 'vi';

  return createPortal(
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
        className="pdocs-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? 'Hồ Sơ Tài Liệu Kỹ Thuật Atlas Rail ETCS' : 'Atlas Rail ETCS Engineering Dossier'}
        data-testid="project-docs-drawer"
      >
        <header className="pdocs-header">
          <div className="pdocs-header-title-group">
            <span className="pdocs-badge-sbb">ATLAS RAIL ETCS v4.0</span>
            <h2 className="pdocs-modal-title">
              {isVi ? 'Hồ Sơ Kỹ Thuật & Tài Liệu Hệ Thống' : 'Engineering Dossier & System Documentation'}
            </h2>
            <span className="pdocs-file-chip tabular">{activeDoc.filename}</span>
          </div>

          <div className="pdocs-header-actions">
            <button
              type="button"
              className={`pdocs-action-btn ${copied ? 'is-copied' : ''}`}
              onClick={handleCopyMarkdown}
              data-testid="project-docs-copy"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="5" y="5" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <span>
                {copied
                  ? isVi ? 'Đã Chép MD' : 'Copied MD'
                  : isVi ? 'Chép Markdown' : 'Copy Markdown'}
              </span>
            </button>

            <button
              type="button"
              className="pdocs-close-btn"
              onClick={onClose}
              aria-label={isVi ? 'Đóng tài liệu' : 'Close documentation'}
              data-testid="project-docs-close"
            >
              ESC
            </button>
          </div>
        </header>

        <nav className="pdocs-tablist" role="tablist" aria-label={isVi ? '4 Tài Liệu Hệ Thống' : '4 System Documents'}>
          {PROJECT_DOCS.map((doc) => {
            const selected = activeIndex === doc.index;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`pdocs-tab-btn ${selected ? 'is-active' : ''}`}
                onClick={() => setActiveIndex(doc.index)}
                data-testid={`project-docs-tab-${doc.index}`}
              >
                {isVi ? doc.labelVi : doc.labelEn}
              </button>
            );
          })}
        </nav>

        <div className="pdocs-body-grid">
          <aside className="pdocs-toc-rail" aria-label={isVi ? 'Chuyển nhanh mục' : 'Quick Section Jump'}>
            <div className="pdocs-toc-title">
              {isVi ? 'Mục Lục Nhanh' : 'Quick Section Jump'}
            </div>
            <ul className="pdocs-toc-list">
              {sectionJumpHeadings.map((heading) => (
                <li key={heading.id}>
                  <button
                    type="button"
                    className={`pdocs-toc-btn ${heading.level === 3 ? 'is-sub' : ''}`}
                    onClick={() => handleJumpToSection(heading.id)}
                  >
                    {heading.text}
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <article ref={scrollBodyRef} className="pdocs-article" tabIndex={0}>
            {parsed.blocks.map((block, idx) => (
              <Fragment key={`${activeDoc.id}-${idx}`}>
                {renderMarkdownBlock(block, idx)}
              </Fragment>
            ))}
          </article>
        </div>

        <footer className="pdocs-footer">
          <span>
            {isVi
              ? 'WebGL 3D nền tạm dừng (0% GPU) khi đang đọc tài liệu.'
              : 'Background 3D WebGL paused (0% GPU) while reading.'}
          </span>
          <span className="tabular">
            {`${activeIndex + 1} / ${PROJECT_DOCS.length} · UNISIG SUBSET-026 B3 R2`}
          </span>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
