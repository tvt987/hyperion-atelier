import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";
import type { Language } from "../i18n/translations";

export interface ProjectDocEntry {
  readonly id: "overview" | "guide" | "architecture" | "skills";
  readonly num: string;
  readonly filename: string;
  readonly tabVi: string;
  readonly tabEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    num: "01",
    filename: "docs/01-project-overview.md",
    tabVi: "01 Tổng Quan",
    tabEn: "01 Overview",
    titleVi: "Tổng Quan Dự Án / Project Overview",
    titleEn: "Project Overview / Tổng Quan Dự Án",
    content: overviewDoc,
  },
  {
    id: "guide",
    num: "02",
    filename: "docs/02-user-guide.md",
    tabVi: "02 Hướng Dẫn",
    tabEn: "02 User Guide",
    titleVi: "Hướng Dẫn Sử Dụng / User Guide",
    titleEn: "User Guide / Hướng Dẫn Sử Dụng",
    content: userGuideDoc,
  },
  {
    id: "architecture",
    num: "03",
    filename: "docs/03-tech-architecture.md",
    tabVi: "03 Công Nghệ",
    tabEn: "03 Tech Stack",
    titleVi: "Công Nghệ Bên Trong / Tech Stack & Architecture",
    titleEn: "Tech Stack & Architecture / Công Nghệ Bên Trong",
    content: techArchDoc,
  },
  {
    id: "skills",
    num: "04",
    filename: "docs/04-engineering-skills.md",
    tabVi: "04 Kỹ Năng",
    tabEn: "04 Skills",
    titleVi: "Kỹ Năng Kỹ Thuật / Engineering Skills Matrix",
    titleEn: "Engineering Skills Matrix / Kỹ Năng Kỹ Thuật",
    content: skillsDoc,
  },
] as const;

export interface MarkdownHeading {
  readonly id: string;
  readonly level: 1 | 2 | 3 | 4;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: "heading"; readonly id: string; readonly level: 1 | 2 | 3 | 4; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "code"; readonly lang: string; readonly code: string }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly type: "hr" };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseMarkdownBlocks(rawMarkdown: string): {
  blocks: MarkdownBlock[];
  headings: MarkdownHeading[];
} {
  const cleaned = rawMarkdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = cleaned.split("\n");
  const blocks: MarkdownBlock[] = [];
  const headings: MarkdownHeading[] = [];
  let headingCounter = 0;
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === "") {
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

    // ATX Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      const id = `docs-sec-${headingCounter}`;
      headings.push({ id, level, text });
      blocks.push({ type: "heading", id, level, text });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // GFM Markdown Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      lines[i + 1].trim().includes("|") &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        if (/^\s*\d+\.\s+/.test(cur)) {
          items.push(cur.replace(/^\s*\d+\.\s+/, "").trim());
          i += 1;
        } else if (/^\s{2,}[-*+]\s+/.test(cur) && items.length > 0) {
          items[items.length - 1] += " | " + cur.replace(/^\s+[-*+]\s+/, "").trim();
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (coalesce contiguous plain text lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        next === "" ||
        next.startsWith("```") ||
        next.startsWith("#") ||
        next.startsWith(">") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return { blocks, headings };
}

/** Pure React JSX inline Markdown renderer (inline code, bold, italic, safe external links). */
function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);
  let tokenIdx = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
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
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="docs-em">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, rawHref] = linkMatch;
        const href = rawHref.trim();
        if (href.startsWith("https://") || href.startsWith("http://")) {
          nodes.push(
            <a
              key={key}
              className="docs-ext-link"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(
            <span key={key} className="docs-inline-code mono">
              {label}
            </span>
          );
        }
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
    match = tokenRegex.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly lang: Language;
  readonly onClose: () => void;
  readonly initialTabIndex?: number;
}

export default function ProjectDocsDrawer({
  lang,
  onClose,
  initialTabIndex = 0,
}: ProjectDocsDrawerProps) {
  const [activeIdx, setActiveIdx] = useState<number>(() =>
    Math.max(0, Math.min(PROJECT_DOCS.length - 1, initialTabIndex))
  );
  const [copied, setCopied] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const articleRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const activeDoc = PROJECT_DOCS[activeIdx];
  const parsed = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);
  const jumpHeadings = useMemo(
    () => parsed.headings.filter((h) => h.level === 2 || h.level === 3),
    [parsed.headings]
  );

  // Pause background WebGL completely while reading documentation (0% GPU usage)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Escape key closes drawer cleanly
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  // Reset article scroll & copied indicator when switching tabs
  useEffect(() => {
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
    setActiveSectionId(jumpHeadings[0]?.id ?? null);
    setCopied(false);
  }, [activeIdx, jumpHeadings]);

  const handleBackdropClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        onClose();
      }
    },
    [onClose]
  );

  const handleCopyMarkdown = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(activeDoc.content).catch(() => {
        // Ignore clipboard denial in restricted preview contexts
      });
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  }, [activeDoc.content]);

  const handleJumpToSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    const targetEl = articleRef.current?.querySelector<HTMLElement>(`#${sectionId}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const isVi = lang === "vi";

  const drawerContent = (
    <div
      className="docs-modal-backdrop"
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        className="docs-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? "Tài Liệu Kỹ Thuật Echo Sonar v4.0" : "Echo Sonar v4.0 Engineering Dossier"}
        data-testid="project-docs-drawer"
      >
        {/* Top Modal Header */}
        <header className="docs-modal-header">
          <div className="docs-header-brand">
            <span className="docs-brand-chip mono">ECHO SONAR v4.0</span>
            <h2 className="docs-modal-title">
              {isVi ? activeDoc.titleVi : activeDoc.titleEn}
            </h2>
            <span className="docs-file-pill mono">{activeDoc.filename}</span>
          </div>

          <div className="docs-header-actions">
            <button
              type="button"
              data-testid="project-docs-copy"
              className={`docs-action-btn mono ${copied ? "copied" : ""}`}
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? "Đã Chép MD"
                  : "Copied MD"
                : isVi
                ? "Chép Markdown"
                : "Copy Markdown"}
            </button>
            <button
              type="button"
              data-testid="project-docs-close"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC
            </button>
          </div>
        </header>

        {/* 4 Standalone Markdown Document Tabs */}
        <nav
          className="docs-tab-strip"
          role="tablist"
          aria-label={isVi ? "Danh mục 4 tài liệu dự án" : "4 Project Dossier Documents"}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${idx}`}
                className={`docs-tab-btn ${isSelected ? "active" : ""}`}
                onClick={() => setActiveIdx(idx)}
              >
                <span className="docs-tab-primary mono">
                  {isVi ? doc.tabVi : doc.tabEn}
                </span>
                <span className="docs-tab-sub">
                  {isVi ? doc.tabEn : doc.tabVi}
                </span>
              </button>
            );
          })}
        </nav>

        {/* 2-Column Body: Quick Section Jump Sidebar + Scrollable Markdown Article */}
        <div className="docs-modal-body">
          <aside
            className="docs-toc-sidebar"
            aria-label={isVi ? "Mục lục nhanh" : "Quick Section Jump"}
          >
            <div className="docs-toc-label mono">
              {isVi ? "CHUYỂN NHANH MỤC" : "QUICK SECTION JUMP"}
            </div>
            <div className="docs-toc-list">
              {jumpHeadings.map((heading) => (
                <button
                  key={heading.id}
                  type="button"
                  className={`docs-toc-btn level-${heading.level} ${
                    activeSectionId === heading.id ? "active" : ""
                  }`}
                  onClick={() => handleJumpToSection(heading.id)}
                >
                  {heading.text.replace(/[`*]/g, "")}
                </button>
              ))}
            </div>
          </aside>

          <article
            ref={articleRef}
            className="docs-article-pane"
            tabIndex={0}
          >
            {parsed.blocks.map((block, bIdx) => {
              const bKey = `${activeDoc.id}-b-${bIdx}`;
              switch (block.type) {
                case "heading": {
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
                case "paragraph":
                  return (
                    <p key={bKey} className="docs-p">
                      {renderInlineMarkdown(block.text, bKey)}
                    </p>
                  );
                case "blockquote":
                  return (
                    <blockquote key={bKey} className="docs-quote">
                      {block.lines.map((line, lIdx) => (
                        <div key={`${bKey}-q-${lIdx}`}>
                          {renderInlineMarkdown(line, `${bKey}-q-${lIdx}`)}
                        </div>
                      ))}
                    </blockquote>
                  );
                case "code":
                  return (
                    <div key={bKey} className="docs-code-wrap">
                      {block.lang && (
                        <div className="docs-code-lang mono">{block.lang}</div>
                      )}
                      <pre className="docs-code-pre mono">
                        <code>{block.code}</code>
                      </pre>
                    </div>
                  );
                case "ul":
                  return (
                    <ul key={bKey} className="docs-ul">
                      {block.items.map((item, iIdx) => (
                        <li key={`${bKey}-li-${iIdx}`}>
                          {renderInlineMarkdown(item, `${bKey}-li-${iIdx}`)}
                        </li>
                      ))}
                    </ul>
                  );
                case "ol":
                  return (
                    <ol key={bKey} className="docs-ol">
                      {block.items.map((item, iIdx) => (
                        <li key={`${bKey}-oi-${iIdx}`}>
                          {renderInlineMarkdown(item, `${bKey}-oi-${iIdx}`)}
                        </li>
                      ))}
                    </ol>
                  );
                case "table":
                  return (
                    <div key={bKey} className="docs-table-wrap">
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
                              {row.map((cell, cIdx) => (
                                <td key={`${bKey}-td-${rIdx}-${cIdx}`}>
                                  {renderInlineMarkdown(cell, `${bKey}-td-${rIdx}-${cIdx}`)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                case "hr":
                  return <hr key={bKey} className="docs-hr" />;
              }
            })}
          </article>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return null;
  }
  return createPortal(drawerContent, document.body);
}
