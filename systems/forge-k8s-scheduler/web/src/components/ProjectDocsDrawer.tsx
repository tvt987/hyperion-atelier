import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PROJECT_DOCS_CATALOG,
  extractDocHeadings,
  slugifyHeading,
} from "../docs/docsCatalog";
import type { Locale } from "../i18n/translations";

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3; readonly id: string; readonly text: string }
  | { readonly type: "hr" }
  | { readonly type: "code"; readonly lang: string; readonly code: string }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "paragraph"; readonly text: string };

function splitTableRow(line: string): string[] {
  const stripped = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return stripped.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingOrdinal = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].replace(/\s+#+\s*$/, "").trim();
      headingOrdinal += 1;
      blocks.push({
        type: "heading",
        level,
        id: slugifyHeading(text, headingOrdinal),
        text,
      });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrim = lines[i].trim();
        if (!rowTrim || !rowTrim.includes("|")) break;
        rows.push(splitTableRow(rowTrim));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const bullet = /^[-*]\s+(.+)$/.exec(cur);
        if (bullet) {
          items.push(bullet[1].trim());
          i += 1;
        } else if (
          items.length > 0 &&
          cur &&
          !cur.startsWith("#") &&
          !cur.startsWith("```") &&
          !cur.startsWith("|") &&
          !/^\d+\.\s+/.test(cur)
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const numbered = /^\d+\.\s+(.+)$/.exec(cur);
        if (numbered) {
          items.push(numbered[1].trim());
          i += 1;
        } else if (
          items.length > 0 &&
          cur &&
          !cur.startsWith("#") &&
          !cur.startsWith("```") &&
          !cur.startsWith("|") &&
          !/^[-*]\s+/.test(cur)
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith("#") ||
        cur.startsWith("```") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        (cur.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    } else {
      i += 1;
    }
  }

  return blocks;
}

const INLINE_TOKEN_SOURCE =
  "(`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*]+\\*|\\[[^\\]]+\\]\\(https?:\\/\\/[^)\\s]+\\))";

export function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  depth = 0
): ReactNode[] {
  if (depth > 3) {
    return [text];
  }
  const tokenRe = new RegExp(INLINE_TOKEN_SOURCE, "g");
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx}`;
    tokenIdx += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="docs-inline-code mono">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="docs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`, depth + 1)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="docs-link"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
    if (tokenRe.lastIndex <= match.index) {
      tokenRe.lastIndex = match.index + 1;
    }
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export default function ProjectDocsDrawer({
  open,
  onClose,
  locale,
}: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  // Dispatch WebGL background pause so reading docs consumes 0% GPU
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: open } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } })
      );
    };
  }, [open]);

  // Escape key closes drawer cleanly
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  // Reset scroll to top on tab switch
  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex, open]);

  const activeDoc = PROJECT_DOCS_CATALOG[activeIndex] ?? PROJECT_DOCS_CATALOG[0];

  const blocks = useMemo(
    () => parseMarkdownBlocks(activeDoc.markdown),
    [activeDoc.markdown]
  );

  const sectionHeadings = useMemo(
    () => extractDocHeadings(activeDoc.markdown).filter((h) => h.level === 2),
    [activeDoc.markdown]
  );

  const handleCopyMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [activeDoc.markdown]);

  const handleJumpToSection = useCallback((sectionId: string) => {
    const container = contentScrollRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(sectionId)}`);
    if (target) {
      const top = Math.max(0, target.offsetTop - 16);
      container.scrollTop = top;
    }
  }, []);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const isVi = locale === "vi";
  const byteSizeKb = (new TextEncoder().encode(activeDoc.markdown).length / 1024).toFixed(1);

  return createPortal(
    <div
      className="docs-modal-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="docs-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? "Tài Liệu Kỹ Thuật Dự Án" : "Engineering Documentation Dossier"}
        data-testid="project-docs-drawer"
      >
        {/* Drawer Header */}
        <header className="docs-drawer-head">
          <div className="docs-head-title-wrap">
            <span className="docs-eyebrow mono">
              FORGE K8S SCHEDULER // {isVi ? "HỒ SƠ KỸ THUẬT WAVE 18" : "ENGINEERING DOSSIER"}
            </span>
            <h2 className="docs-head-title">
              {isVi ? activeDoc.titleVi : activeDoc.titleEn}
              <span className="docs-file-chip mono">docs/{activeDoc.filename}</span>
            </h2>
          </div>

          <div className="docs-head-actions">
            <span className="docs-meta-pill mono">
              {byteSizeKb} KB · WebGL PAUSED
            </span>
            <button
              type="button"
              className={copied ? "docs-action-btn copied mono" : "docs-action-btn mono"}
              onClick={handleCopyMarkdown}
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <rect
                  x="5"
                  y="5"
                  width="8.5"
                  height="8.5"
                  rx="1.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M3.5 11H2.5a1 1 0 0 1-1-1V2.5a1 1 0 0 1 1-1H10a1 1 0 0 1 1 1v1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
              <span>
                {copied
                  ? isVi
                    ? "Đã Chép MD"
                    : "Copied MD"
                  : isVi
                    ? "Chép Markdown"
                    : "Copy Markdown"}
              </span>
            </button>
            <button
              type="button"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC ×
            </button>
          </div>
        </header>

        {/* 4 Standalone Document Switcher Tabs */}
        <nav
          className="docs-tab-strip"
          role="tablist"
          aria-label={isVi ? "Chọn tài liệu dự án" : "Project documentation tabs"}
        >
          {PROJECT_DOCS_CATALOG.map((doc) => {
            const isSelected = doc.index === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${doc.index}`}
                className={isSelected ? "docs-tab-btn active" : "docs-tab-btn"}
                onClick={() => setActiveIndex(doc.index)}
              >
                <span className="docs-tab-primary">
                  {isVi ? doc.tabLabelVi : doc.tabLabelEn}
                </span>
                <span className="docs-tab-sub mono">{doc.filename}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Split Body: Quick Section Jump Rail + Pure JSX Markdown Article */}
        <div className="docs-body-grid">
          <aside className="docs-toc-rail" aria-label={isVi ? "Mục lục nhanh" : "Quick Section Jump"}>
            <div className="docs-toc-heading mono">
              {isVi ? "NHẢY MỤC NHANH" : "QUICK SECTION JUMP"}
            </div>
            <div className="docs-toc-list">
              {sectionHeadings.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="docs-toc-btn"
                  onClick={() => handleJumpToSection(sec.id)}
                >
                  {sec.text}
                </button>
              ))}
            </div>
          </aside>

          <article ref={contentScrollRef} className="docs-article-scroll">
            <div className="docs-markdown-body">
              {blocks.map((block, idx) => {
                const key = `${activeDoc.id}-blk-${idx}`;
                switch (block.type) {
                  case "heading":
                    if (block.level === 1) {
                      return (
                        <h1 key={key} id={block.id} className="docs-h1">
                          {renderInlineMarkdown(block.text, key)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2 key={key} id={block.id} className="docs-h2">
                          {renderInlineMarkdown(block.text, key)}
                        </h2>
                      );
                    }
                    return (
                      <h3 key={key} id={block.id} className="docs-h3">
                        {renderInlineMarkdown(block.text, key)}
                      </h3>
                    );

                  case "hr":
                    return <hr key={key} className="docs-hr" />;

                  case "code":
                    return (
                      <div key={key} className="docs-code-wrap">
                        {block.lang && (
                          <div className="docs-code-lang mono">{block.lang}</div>
                        )}
                        <pre className="docs-code-pre mono">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );

                  case "table":
                    return (
                      <div key={key} className="docs-table-wrap">
                        <table className="docs-table">
                          <thead>
                            <tr>
                              {block.headers.map((header, hIdx) => (
                                <th key={`${key}-th-${hIdx}`}>
                                  {renderInlineMarkdown(header, `${key}-th-${hIdx}`)}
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

                  case "ul":
                    return (
                      <ul key={key} className="docs-ul">
                        {block.items.map((item, iIdx) => (
                          <li key={`${key}-li-${iIdx}`}>
                            {renderInlineMarkdown(item, `${key}-li-${iIdx}`)}
                          </li>
                        ))}
                      </ul>
                    );

                  case "ol":
                    return (
                      <ol key={key} className="docs-ol">
                        {block.items.map((item, iIdx) => (
                          <li key={`${key}-oli-${iIdx}`}>
                            {renderInlineMarkdown(item, `${key}-oli-${iIdx}`)}
                          </li>
                        ))}
                      </ol>
                    );

                  case "paragraph":
                  default:
                    return (
                      <p key={key} className="docs-p">
                        {renderInlineMarkdown(block.text, key)}
                      </p>
                    );
                }
              })}
            </div>
          </article>
        </div>
      </section>
    </div>,
    document.body
  );
}
