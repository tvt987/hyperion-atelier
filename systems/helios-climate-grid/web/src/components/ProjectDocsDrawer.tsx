import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "../data/i18n";
import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";

export interface ProjectDocEntry {
  readonly id: string;
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    filename: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    titleVi: "Tổng Quan Dự Án & ROI Kỹ Thuật",
    titleEn: "Project Overview & Engineering ROI",
    content: overviewDoc,
  },
  {
    id: "user-guide",
    filename: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    titleVi: "Hướng Dẫn Sử Dụng & Điều Khiển 3D",
    titleEn: "Interactive User Guide & 3D Controls",
    content: userGuideDoc,
  },
  {
    id: "tech-architecture",
    filename: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Tech Stack",
    titleVi: "Công Nghệ Bên Trong & Kiến Trúc 60 FPS",
    titleEn: "Tech Stack, Physics & 60 FPS Architecture",
    content: techArchDoc,
  },
  {
    id: "engineering-skills",
    filename: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Skills",
    titleVi: "Ma Trận Kỹ Năng Kỹ Thuật Solution Architect",
    titleEn: "Solution Architect Engineering Skills Matrix",
    content: skillsDoc,
  },
] as const;

export interface DocHeadingAnchor {
  readonly id: string;
  readonly level: number;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "code"; readonly language: string; readonly code: string }
  | { readonly type: "hr" }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> };

function slugifyHeading(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `pdoc-sec-${index}-${base || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isSafeLinkHref(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("/")
  );
}

/** Pure, zero-HTML-sink block parser supporting headings, fenced code, tables, lists, blockquotes & rules. */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const language = fenceMatch[1] || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, headingIdx);
      headingIdx += 1;
      blocks.push({ type: "heading", level, id, text });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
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

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (1. )
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (coalesce contiguous non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === "" ||
        /^```/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        curTrim.startsWith(">") ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        (curTrim.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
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

export function extractDocHeadings(markdown: string): DocHeadingAnchor[] {
  return parseMarkdownBlocks(markdown)
    .filter((b): b is Extract<MarkdownBlock, { type: "heading" }> => b.type === "heading" && (b.level === 2 || b.level === 3))
    .map((h) => ({ id: h.id, level: h.level, text: h.text }));
}

const INLINE_TOKEN_SOURCE = "(`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*]+\\*|\\[[^\\]]+\\]\\([^)]+\\))";

export function renderInlineMarkdown(text: string, keyPrefix: string, depth = 0): ReactNode[] {
  if (depth > 3) {
    return [text];
  }
  const out: ReactNode[] = [];
  const regex = new RegExp(INLINE_TOKEN_SOURCE, "g");
  let lastIndex = 0;
  let tokenIdx = 0;

  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      out.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx}`;
    tokenIdx += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      out.push(
        <code key={key} className="pdocs-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      out.push(
        <strong key={key} className="pdocs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`, depth + 1)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      out.push(
        <em key={key} className="pdocs-em">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeLinkHref(linkMatch[2])) {
        const external = linkMatch[2].startsWith("http://") || linkMatch[2].startsWith("https://");
        out.push(
          <a
            key={key}
            href={linkMatch[2]}
            className="pdocs-link"
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        out.push(token);
      }
    } else {
      out.push(token);
    }

    lastIndex = match.index + token.length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    out.push(text.slice(lastIndex));
  }
  return out;
}

function renderMarkdownBlock(block: MarkdownBlock, idx: number): ReactNode {
  const key = `blk-${idx}`;
  switch (block.type) {
    case "heading": {
      const content = renderInlineMarkdown(block.text, key);
      if (block.level === 1) {
        return (
          <h1 key={key} id={block.id} className="pdocs-h1">
            {content}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={key} id={block.id} className="pdocs-h2">
            {content}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={key} id={block.id} className="pdocs-h3">
            {content}
          </h3>
        );
      }
      return (
        <h4 key={key} id={block.id} className="pdocs-h4">
          {content}
        </h4>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="pdocs-p">
          {renderInlineMarkdown(block.text, key)}
        </p>
      );
    case "hr":
      return <hr key={key} className="pdocs-hr" />;
    case "blockquote":
      return (
        <blockquote key={key} className="pdocs-quote">
          {block.lines.map((line, li) => (
            <p key={`${key}-q-${li}`}>{renderInlineMarkdown(line, `${key}-q-${li}`)}</p>
          ))}
        </blockquote>
      );
    case "code":
      return (
        <div key={key} className="pdocs-code-wrap">
          <div className="pdocs-code-head">{block.language}</div>
          <pre className="pdocs-code-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "ul":
      return (
        <ul key={key} className="pdocs-ul">
          {block.items.map((item, li) => (
            <li key={`${key}-li-${li}`}>{renderInlineMarkdown(item, `${key}-li-${li}`)}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={key} className="pdocs-ol">
          {block.items.map((item, li) => (
            <li key={`${key}-oi-${li}`}>{renderInlineMarkdown(item, `${key}-oi-${li}`)}</li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div key={key} className="pdocs-table-scroll">
          <table className="pdocs-table">
            <thead>
              <tr>
                {block.headers.map((head, hi) => (
                  <th key={`${key}-th-${hi}`}>{renderInlineMarkdown(head, `${key}-th-${hi}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={`${key}-tr-${ri}`}>
                  {block.headers.map((_, ci) => (
                    <td key={`${key}-td-${ri}-${ci}`}>
                      {renderInlineMarkdown(row[ci] ?? "", `${key}-td-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

export default function ProjectDocsDrawer({ open, onClose, locale }: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const articleRef = useRef<HTMLDivElement | null>(null);

  // Pause background WebGL cleanly while the documentation reader is open (0% GPU usage while reading)
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [open]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);
  const headings = useMemo(
    () =>
      blocks
        .filter(
          (b): b is Extract<MarkdownBlock, { type: "heading" }> =>
            b.type === "heading" && (b.level === 2 || b.level === 3)
        )
        .map((h) => ({ id: h.id, level: h.level, text: h.text })),
    [blocks]
  );

  // Reset scroll top when switching between the 4 standalone markdown docs
  useEffect(() => {
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const isVi = locale === "vi";

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (headingId: string) => {
    const container = articleRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(headingId)}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return createPortal(
    <div
      className="pdocs-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="pdocs-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdocs-dialog-title"
        data-testid="project-docs-drawer"
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="pdocs-header">
          <div className="pdocs-title-group">
            <span className="pdocs-kicker">HELIOS CLIMATE GRID // ENGINEERING DOSSIER</span>
            <h2 id="pdocs-dialog-title" className="pdocs-title">
              {isVi ? activeDoc.titleVi : activeDoc.titleEn}
            </h2>
          </div>

          <div className="pdocs-header-actions">
            <span className="pdocs-file-pill">{activeDoc.filename}</span>
            <button
              type="button"
              className="pdocs-action-btn"
              onClick={handleCopyMarkdown}
              data-testid="project-docs-copy"
            >
              {copied ? (isVi ? "Đã Sao Chép" : "Copied") : isVi ? "Chép Markdown" : "Copy Markdown"}
            </button>
            <button
              type="button"
              className="pdocs-close-btn"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
              data-testid="project-docs-close"
            >
              {isVi ? "Đóng" : "Close"}
            </button>
          </div>
        </header>

        <nav className="pdocs-tabs" role="tablist" aria-label="Project Documentation Chapters">
          {PROJECT_DOCS.map((doc, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`project-docs-tab-${idx}`}
                className={`pdocs-tab-btn ${selected ? "pdocs-tab-active" : ""}`}
                onClick={() => setActiveIndex(idx)}
              >
                {isVi ? doc.tabLabelVi : doc.tabLabelEn}
              </button>
            );
          })}
        </nav>

        <div className="pdocs-body-grid">
          <aside className="pdocs-toc" aria-label={isVi ? "Chuyển nhanh mục" : "Quick Section Jump"}>
            <div className="pdocs-toc-label">{isVi ? "Chuyển Nhanh Mục" : "Quick Section Jump"}</div>
            <div className="pdocs-toc-list">
              {headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`pdocs-toc-btn ${h.level === 3 ? "pdocs-toc-sub" : ""}`}
                  onClick={() => handleJumpToSection(h.id)}
                >
                  {h.text}
                </button>
              ))}
            </div>
          </aside>

          <article ref={articleRef} className="pdocs-article" tabIndex={0}>
            {blocks.map((block, idx) => renderMarkdownBlock(block, idx))}
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}
