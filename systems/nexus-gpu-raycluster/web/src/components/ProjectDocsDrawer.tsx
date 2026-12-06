import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  extractTocHeadings,
  parseInlineTokens,
  parseMarkdownBlocks,
  PROJECT_DOCS,
  type MarkdownBlock,
} from "../docs/docsCatalog";
import type { Lang } from "../i18n/translations";

export interface ProjectDocsDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  initialTab?: 0 | 1 | 2 | 3;
}

function renderInline(text: string, keyPrefix: string) {
  const tokens = parseInlineTokens(text);
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (tok.kind === "code") {
      return (
        <code key={key} className="docs-inline-code">
          {tok.value}
        </code>
      );
    }
    if (tok.kind === "strong") {
      return <strong key={key}>{tok.value}</strong>;
    }
    if (tok.kind === "em") {
      return <em key={key}>{tok.value}</em>;
    }
    if (tok.kind === "link") {
      return (
        <a
          key={key}
          className="docs-link"
          href={tok.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {tok.label}
        </a>
      );
    }
    return <Fragment key={key}>{tok.value}</Fragment>;
  });
}

function renderMarkdownBlock(block: MarkdownBlock, idx: number) {
  const key = `blk-${idx}`;
  switch (block.type) {
    case "heading": {
      if (block.level === 1) {
        return (
          <h1 key={key} id={block.id} className="docs-h1">
            {renderInline(block.text, key)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={key} id={block.id} className="docs-h2">
            {renderInline(block.text, key)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={key} id={block.id} className="docs-h3">
            {renderInline(block.text, key)}
          </h3>
        );
      }
      return (
        <h4 key={key} id={block.id} className="docs-h4">
          {renderInline(block.text, key)}
        </h4>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="docs-p">
          {renderInline(block.text, key)}
        </p>
      );
    case "blockquote":
      return (
        <blockquote key={key} className="docs-blockquote">
          {block.lines.map((line, lIdx) => (
            <p key={`${key}-q-${lIdx}`} className="docs-quote-line">
              {renderInline(line, `${key}-q-${lIdx}`)}
            </p>
          ))}
        </blockquote>
      );
    case "code":
      return (
        <div key={key} className="docs-code-block">
          <div className="docs-code-lang">{block.language}</div>
          <pre className="docs-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "ul":
      return (
        <ul key={key} className="docs-list">
          {block.items.map((item, iIdx) => (
            <li key={`${key}-li-${iIdx}`}>{renderInline(item, `${key}-li-${iIdx}`)}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={key} className="docs-list docs-list-ordered">
          {block.items.map((item, iIdx) => (
            <li key={`${key}-oli-${iIdx}`}>{renderInline(item, `${key}-oli-${iIdx}`)}</li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div key={key} className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                {block.headers.map((head, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>{renderInline(head, `${key}-th-${hIdx}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {block.headers.map((_, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInline(row[cIdx] ?? "", `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr key={key} className="docs-hr" />;
  }
}

export default function ProjectDocsDrawer({
  open,
  onClose,
  lang,
  initialTab = 0,
}: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(initialTab);
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const blocks = useMemo(
    () => (open ? parseMarkdownBlocks(activeDoc.content) : []),
    [open, activeDoc.content]
  );
  const tocHeadings = useMemo(() => extractTocHeadings(blocks), [blocks]);

  // Pause background WebGL at 0% GPU while Docs Drawer is open; resume on close/unmount
  useEffect(() => {
    if (!open || typeof window === "undefined") {
      return;
    }
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [open]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  // Reset scroll & copy confirmation when switching tabs
  useEffect(() => {
    setCopied(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeIndex, open]);

  const handleCopyMarkdown = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(activeDoc.content).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      });
    }
  }, [activeDoc.content]);

  const handleJumpSection = useCallback((sectionId: string) => {
    const container = scrollRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const isVi = lang === "vi";
  const headerTitle = isVi
    ? "Hồ Sơ Kiến Trúc & Tài Liệu Kỹ Thuật"
    : "Engineering Dossier & Technical Docs";
  const subtitle = isVi
    ? "4 tài liệu Markdown độc lập phản ánh 100% mã nguồn thực tế — WebGL nền tạm dừng 0% GPU"
    : "4 standalone Markdown dossiers grounded in the real codebase — background WebGL paused";

  return createPortal(
    <div
      className="docs-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="docs-drawer"
        data-testid="project-docs-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={headerTitle}
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="docs-header">
          <div className="docs-header-brand">
            <span className="docs-header-badge">NEXUS DOCS v4.0</span>
            <div className="docs-header-copy">
              <h2 className="docs-header-title">{headerTitle}</h2>
              <p className="docs-header-sub">{subtitle}</p>
            </div>
          </div>

          <div className="docs-header-actions">
            <span className="docs-file-chip">docs/{activeDoc.fileName}</span>
            <button
              type="button"
              className="docs-action-btn"
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? "Đã Chép MD"
                  : "Copied MD"
                : isVi
                  ? "Sao Chép MD"
                  : "Copy Markdown"}
            </button>
            <button
              type="button"
              className="docs-close-btn"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
            >
              {isVi ? "Đóng (Esc)" : "Close (Esc)"}
            </button>
          </div>
        </header>

        <nav className="docs-tab-strip" role="tablist" aria-label="Documentation Sections">
          {PROJECT_DOCS.map((doc) => {
            const isActive = doc.index === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`project-docs-tab-${doc.index}`}
                className={`docs-tab-btn ${isActive ? "is-active" : ""}`}
                onClick={() => setActiveIndex(doc.index)}
              >
                <span className="docs-tab-label">{isVi ? doc.tabVi : doc.tabEn}</span>
                <span className="docs-tab-file">{doc.fileName}</span>
              </button>
            );
          })}
        </nav>

        <div className="docs-body-grid">
          <aside className="docs-toc-rail" aria-label={isVi ? "Mục lục nhanh" : "Quick Section Jump"}>
            <div className="docs-toc-title">
              {isVi ? "Chuyển Nhanh Mục" : "Quick Section Jump"}
            </div>
            <div className="docs-toc-list">
              {tocHeadings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className="docs-toc-btn"
                  onClick={() => handleJumpSection(h.id)}
                >
                  {h.text}
                </button>
              ))}
            </div>
            <div className="docs-toc-meta">
              <span>{isVi ? "Ngôn ngữ:" : "Bilingual:"} VI / EN</span>
              <span>{isVi ? "Định dạng:" : "Renderer:"} Pure React JSX</span>
            </div>
          </aside>

          <article ref={scrollRef} className="docs-article-scroll">
            <div className="docs-article-inner">
              {blocks.map((blk, idx) => renderMarkdownBlock(blk, idx))}
            </div>
          </article>
        </div>
      </section>
    </div>,
    document.body
  );
}
