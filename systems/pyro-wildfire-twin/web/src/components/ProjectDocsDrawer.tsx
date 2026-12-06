import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PROJECT_DOCS_CATALOG } from "../docs/projectDocsCatalog";
import type { Locale } from "../i18n/translations";
import { CopyIcon } from "./Icons";
import "../styles/project-docs.css";

export interface ProjectDocsDrawerProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
}

interface MarkdownSectionAnchor {
  readonly id: string;
  readonly level: 2 | 3;
  readonly text: string;
}

type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string; id: string }
  | { type: "paragraph"; text: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "code"; lang: string; code: string }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" };

function slugifyHeading(raw: string, index: number): string {
  const ascii = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `pdocs-sec-${index}-${ascii || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseMarkdownDocument(raw: string): {
  blocks: MarkdownBlock[];
  sections: MarkdownSectionAnchor[];
} {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  const sections: MarkdownSectionAnchor[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || "text";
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
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // ATX Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, sections.length);
      blocks.push({ type: "heading", level, text, id });
      if (level === 2 || level === 3) {
        const cleanLabel = text.replace(/`/g, "").replace(/\*\*/g, "");
        sections.push({ id, level, text: cleanLabel });
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    // GFM Pipe Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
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
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curr = lines[i].trim();
      if (
        curr.length === 0 ||
        curr.startsWith("```") ||
        curr.startsWith(">") ||
        /^(#{1,4})\s+/.test(curr) ||
        /^-{3,}$/.test(curr) ||
        /^[-*]\s+/.test(curr) ||
        /^\d+\.\s+/.test(curr) ||
        (curr.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curr);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    } else {
      i += 1;
    }
  }

  return { blocks, sections };
}

/** Pure React inline formatter supporting **bold**, `code`, *italic*, and safe http(s) links. */
function renderInlineNodes(text: string, keyPrefix: string): ReactNode[] {
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokIdx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="pdocs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="pdocs-strong">
          {renderInlineNodes(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith("[")) {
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
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export default function ProjectDocsDrawer({
  open,
  locale,
  onClose,
}: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const readerRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS_CATALOG[activeIndex] ?? PROJECT_DOCS_CATALOG[0];

  const parsed = useMemo(
    () => parseMarkdownDocument(activeDoc.content),
    [activeDoc.content],
  );

  // Pause background WebGL strictly while the docs reader is open (0% GPU burn while reading)
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [open]);

  // Escape key closes the docs modal cleanly
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  // Reset scroll to top when switching tabs
  useEffect(() => {
    if (readerRef.current) {
      readerRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const isVi = locale === "vi";

  return createPortal(
    <div
      className="pdocs-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="pdocs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? "Tài Liệu Kỹ Thuật PyroTwin" : "PyroTwin Engineering Documentation"}
        data-testid="project-docs-drawer"
      >
        <header className="pdocs-header">
          <div className="pdocs-title-block">
            <span className="pdocs-badge">DOCS 4/4</span>
            <div className="pdocs-title-meta">
              <h2>
                {isVi
                  ? "Hồ Sơ Kỹ Thuật & Hướng Dẫn PyroTwin"
                  : "PyroTwin Engineering Dossier & Guide"}
              </h2>
              <span className="pdocs-file-tag">{activeDoc.filename}</span>
            </div>
          </div>

          <div className="pdocs-header-actions">
            <button
              type="button"
              className={`pdocs-action-btn ${copied ? "pdocs-action-btn-copied" : ""}`}
              data-testid="project-docs-copy"
              onClick={handleCopyMarkdown}
            >
              <CopyIcon className="icon-xs" />
              <span>
                {copied
                  ? isVi
                    ? "Đã chép Markdown"
                    : "Copied Markdown"
                  : isVi
                    ? "Chép Markdown"
                    : "Copy Markdown"}
              </span>
            </button>
            <button
              type="button"
              className="pdocs-close-btn"
              data-testid="project-docs-close"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC
            </button>
          </div>
        </header>

        <nav
          className="pdocs-tabs-bar"
          role="tablist"
          aria-label={isVi ? "Danh mục tài liệu dự án" : "Project documentation tabs"}
        >
          {PROJECT_DOCS_CATALOG.map((doc, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${idx}`}
                className={`pdocs-tab-btn ${isSelected ? "pdocs-tab-btn-active" : ""}`}
                onClick={() => setActiveIndex(idx)}
              >
                <span className="pdocs-tab-title">
                  {isVi ? doc.tabLabelVi : doc.tabLabelEn}
                </span>
                <span className="pdocs-tab-sub">
                  {isVi ? doc.subtitleVi : doc.subtitleEn}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="pdocs-body-grid">
          <aside
            className="pdocs-toc-rail"
            aria-label={isVi ? "Mục lục nhanh" : "Quick Section Jump"}
          >
            <div className="pdocs-toc-heading">
              {isVi ? "Mục Lục Nhanh" : "Quick Section Jump"}
            </div>
            {parsed.sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`pdocs-toc-btn ${sec.level === 3 ? "pdocs-toc-btn-sub" : ""}`}
                onClick={() => handleJumpToSection(sec.id)}
              >
                {sec.text}
              </button>
            ))}
          </aside>

          <div ref={readerRef} className="pdocs-reader" tabIndex={0}>
            <article className="pdocs-article">
              {parsed.blocks.map((block, bIdx) => {
                const bKey = `${activeDoc.id}-b-${bIdx}`;
                if (block.type === "heading") {
                  if (block.level === 1) {
                    return (
                      <h1 key={bKey} id={block.id} className="pdocs-h1">
                        {renderInlineNodes(block.text, bKey)}
                      </h1>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h2 key={bKey} id={block.id} className="pdocs-h2">
                        {renderInlineNodes(block.text, bKey)}
                      </h2>
                    );
                  }
                  if (block.level === 3) {
                    return (
                      <h3 key={bKey} id={block.id} className="pdocs-h3">
                        {renderInlineNodes(block.text, bKey)}
                      </h3>
                    );
                  }
                  return (
                    <h4 key={bKey} id={block.id} className="pdocs-h4">
                      {renderInlineNodes(block.text, bKey)}
                    </h4>
                  );
                }
                if (block.type === "paragraph") {
                  return (
                    <p key={bKey} className="pdocs-p">
                      {renderInlineNodes(block.text, bKey)}
                    </p>
                  );
                }
                if (block.type === "blockquote") {
                  return (
                    <blockquote key={bKey} className="pdocs-quote">
                      {block.lines.map((qLine, qIdx) => (
                        <p key={`${bKey}-q-${qIdx}`}>
                          {renderInlineNodes(qLine, `${bKey}-q-${qIdx}`)}
                        </p>
                      ))}
                    </blockquote>
                  );
                }
                if (block.type === "ul") {
                  return (
                    <ul key={bKey} className="pdocs-ul">
                      {block.items.map((item, liIdx) => (
                        <li key={`${bKey}-li-${liIdx}`}>
                          {renderInlineNodes(item, `${bKey}-li-${liIdx}`)}
                        </li>
                      ))}
                    </ul>
                  );
                }
                if (block.type === "ol") {
                  return (
                    <ol key={bKey} className="pdocs-ol">
                      {block.items.map((item, liIdx) => (
                        <li key={`${bKey}-oi-${liIdx}`}>
                          {renderInlineNodes(item, `${bKey}-oi-${liIdx}`)}
                        </li>
                      ))}
                    </ol>
                  );
                }
                if (block.type === "code") {
                  return (
                    <div key={bKey} className="pdocs-pre-wrap">
                      <div className="pdocs-pre-lang">{block.lang}</div>
                      <pre className="pdocs-pre">
                        <code>{block.code}</code>
                      </pre>
                    </div>
                  );
                }
                if (block.type === "table") {
                  return (
                    <div key={bKey} className="pdocs-table-wrap">
                      <table className="pdocs-table">
                        <thead>
                          <tr>
                            {block.headers.map((h, hIdx) => (
                              <th key={`${bKey}-th-${hIdx}`}>
                                {renderInlineNodes(h, `${bKey}-th-${hIdx}`)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={`${bKey}-tr-${rIdx}`}>
                              {row.map((cell, cIdx) => (
                                <td key={`${bKey}-td-${rIdx}-${cIdx}`}>
                                  {renderInlineNodes(cell, `${bKey}-td-${rIdx}-${cIdx}`)}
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
                  <Fragment key={bKey}>
                    <hr className="pdocs-hr" />
                  </Fragment>
                );
              })}
            </article>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
