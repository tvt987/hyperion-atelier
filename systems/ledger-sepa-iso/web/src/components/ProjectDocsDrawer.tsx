import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from '../engine/types';
import {
  PROJECT_DOCS,
  parseMarkdownBlocks,
  type MarkdownBlock,
} from '../docs/projectDocsCatalog';

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly lang: Lang;
  readonly initialTab?: 0 | 1 | 2 | 3;
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRe.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const k = `${keyPrefix}-${partIdx}`;
    partIdx += 1;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={k} className="docs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={k} className="docs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${k}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={k} className="docs-em">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, rawHref] = linkMatch;
        const href = rawHref.trim();
        if (/^https?:\/\//i.test(href)) {
          nodes.push(
            <a
              key={k}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="docs-ext-link"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(
            <code key={k} className="docs-inline-code">
              {label}
            </code>,
          );
        }
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
    match = tokenRe.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderBlock(block: MarkdownBlock, idx: number): ReactNode {
  const key = `blk-${idx}`;
  switch (block.kind) {
    case 'heading': {
      const content = renderInlineMarkdown(block.text, `${key}-h`);
      if (block.level === 1) {
        return (
          <h1 key={key} id={block.id} className="docs-h1">
            {content}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={key} id={block.id} className="docs-h2">
            {content}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={key} id={block.id} className="docs-h3">
            {content}
          </h3>
        );
      }
      return (
        <h4 key={key} id={block.id} className="docs-h4">
          {content}
        </h4>
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="docs-p">
          {renderInlineMarkdown(block.text, `${key}-p`)}
        </p>
      );
    case 'blockquote':
      return (
        <blockquote key={key} className="docs-blockquote">
          {block.lines.map((line, li) => (
            <p key={`${key}-q-${li}`} className="docs-blockquote-line">
              {renderInlineMarkdown(line, `${key}-ql-${li}`)}
            </p>
          ))}
        </blockquote>
      );
    case 'hr':
      return <hr key={key} className="docs-hr" />;
    case 'code':
      return (
        <div key={key} className="docs-code-block">
          <div className="docs-code-head mono">{block.lang.toUpperCase()}</div>
          <pre className="docs-code-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case 'ul':
      return (
        <ul key={key} className="docs-ul">
          {block.items.map((item, ii) => (
            <li key={`${key}-u-${ii}`}>{renderInlineMarkdown(item, `${key}-ui-${ii}`)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="docs-ol">
          {block.items.map((item, ii) => (
            <li key={`${key}-o-${ii}`}>{renderInlineMarkdown(item, `${key}-oi-${ii}`)}</li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <div key={key} className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                {block.headers.map((h, hi) => (
                  <th key={`${key}-th-${hi}`}>{renderInlineMarkdown(h, `${key}-thc-${hi}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={`${key}-tr-${ri}`}>
                  {block.headers.map((_, ci) => (
                    <td key={`${key}-td-${ri}-${ci}`}>
                      {renderInlineMarkdown(row[ci] ?? '', `${key}-tdc-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export default function ProjectDocsDrawer({
  open,
  onClose,
  lang,
  initialTab = 0,
}: ProjectDocsDrawerProps) {
  const [activeIdx, setActiveIdx] = useState<number>(initialTab);
  const [copied, setCopied] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const contentPaneRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIdx] ?? PROJECT_DOCS[0];
  const parsed = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);

  // Pause background WebGL strictly while the Docs Reader is open (0% GPU burn)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: open } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, [open]);

  // Close on Escape while open
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Reset scroll pane to top on tab switch
  useEffect(() => {
    if (contentPaneRef.current) {
      contentPaneRef.current.scrollTop = 0;
    }
    setActiveSectionId(parsed.sections[0]?.id ?? '');
    setCopied(false);
  }, [activeIdx, parsed.sections]);

  const handleCopyMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [activeDoc.content]);

  const handleJumpToSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    const pane = contentPaneRef.current;
    if (!pane) return;
    const target = pane.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, []);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const ui =
    lang === 'vi'
      ? {
          eyebrow: 'HỒ SƠ KỸ THUẬT · WAVE 18',
          title: 'Tài Liệu Dự Án Ledger SEPA ISO v3.0',
          copy: 'Sao chép Markdown',
          copied: 'Đã sao chép .md',
          close: 'Đóng (ESC)',
          tocTitle: 'Mục lục nhanh',
          tabGroupLabel: 'Chọn tài liệu dự án',
          dialogLabel: 'Trình đọc tài liệu kỹ thuật Ledger SEPA ISO',
        }
      : {
          eyebrow: 'ENGINEERING DOSSIER · WAVE 18',
          title: 'Ledger SEPA ISO v3.0 — Project Documentation',
          copy: 'Copy Markdown',
          copied: 'Markdown Copied',
          close: 'Close (ESC)',
          tocTitle: 'Quick Section Jump',
          tabGroupLabel: 'Project documentation tabs',
          dialogLabel: 'Ledger SEPA ISO Technical Documentation Reader',
        };

  return createPortal(
    <div
      className="docs-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        data-testid="project-docs-drawer"
        className="docs-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-label={ui.dialogLabel}
      >
        <header className="docs-modal-header">
          <div className="docs-header-copy">
            <div className="docs-eyebrow-row">
              <span className="pill-badge pill-blue">{ui.eyebrow}</span>
              <span className="pill-badge pill-gold mono">{activeDoc.filename}</span>
            </div>
            <h2 className="docs-modal-title">{ui.title}</h2>
          </div>

          <div className="docs-header-actions">
            <button
              type="button"
              className={`btn ${copied ? 'btn-emerald' : ''}`}
              onClick={handleCopyMarkdown}
            >
              {copied ? ui.copied : ui.copy}
            </button>
            <button
              type="button"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={ui.close}
            >
              {ui.close}
            </button>
          </div>
        </header>

        <nav className="docs-tabs-bar" role="tablist" aria-label={ui.tabGroupLabel}>
          {PROJECT_DOCS.map((doc) => {
            const isActive = doc.tabIndex === activeIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                data-testid={`project-docs-tab-${doc.tabIndex}`}
                aria-selected={isActive}
                className={`docs-tab-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveIdx(doc.tabIndex)}
              >
                <span className="docs-tab-code mono">{doc.code}</span>
                <span>{lang === 'vi' ? doc.tabLabelVi.slice(3) : doc.tabLabelEn.slice(3)}</span>
              </button>
            );
          })}
        </nav>

        <div className="docs-modal-body">
          <aside className="docs-toc-rail" aria-label={ui.tocTitle}>
            <div className="docs-toc-title">{ui.tocTitle}</div>
            <ul className="docs-toc-list">
              {parsed.sections.map((sec) => (
                <li key={sec.id}>
                  <button
                    type="button"
                    className={`docs-toc-link ${sec.level === 3 ? 'is-sub' : ''} ${activeSectionId === sec.id ? 'is-active' : ''}`}
                    onClick={() => handleJumpToSection(sec.id)}
                  >
                    {sec.text}
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <article ref={contentPaneRef} className="docs-content-pane">
            <div className="docs-article">
              {parsed.blocks.map((block, idx) => renderBlock(block, idx))}
            </div>
          </article>
        </div>
      </section>
    </div>,
    document.body,
  );
}
