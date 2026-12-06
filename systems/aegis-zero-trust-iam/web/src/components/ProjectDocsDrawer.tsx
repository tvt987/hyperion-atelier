import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";
import type { Locale } from "../i18n/translations";

export interface ProjectDocItem {
  readonly id: string;
  readonly code: string;
  readonly fileName: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly markdown: string;
}

export const PROJECT_DOCS: readonly ProjectDocItem[] = [
  {
    id: "overview",
    code: "01",
    fileName: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    subtitleVi: "Bài toán thực tế, tô-pô 27 nút, Living World 3D & ROI",
    subtitleEn: "Domain problem, 27-node topology, Living World 3D & ROI",
    markdown: overviewDoc,
  },
  {
    id: "user-guide",
    code: "02",
    fileName: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    subtitleVi: "Điều khiển 3D, 4 pha Choreography, Workbench & Phím tắt",
    subtitleEn: "3D controls, 4-phase choreography, Workbench & shortcuts",
    markdown: userGuideDoc,
  },
  {
    id: "tech-architecture",
    code: "03",
    fileName: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Tech & Arch",
    subtitleVi: ".NET 10 + React 19 Twin, 5 GLSL Shaders, 60 FPS & OWASP CSP",
    subtitleEn: ".NET 10 + React 19 Twin, 5 GLSL shaders, 60 FPS & OWASP CSP",
    markdown: techArchDoc,
  },
  {
    id: "engineering-skills",
    code: "04",
    fileName: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Eng Skills",
    subtitleVi: "Ma trận năng lực Solution Architect, ADRs & Kiểm định CI/CD",
    subtitleEn: "Solution Architect matrix, ADRs & CI/CD verification rigor",
    markdown: skillsDoc,
  },
] as const;

export interface DocHeading {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly text: string;
}

export type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3; readonly id: string; readonly text: string }
  | { readonly type: "hr" }
  | { readonly type: "code"; readonly language: string; readonly code: string }
  | {
      readonly type: "table";
      readonly headers: readonly string[];
      readonly alignments: readonly ("left" | "center" | "right")[];
      readonly rows: readonly (readonly string[])[];
    }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "paragraph"; readonly text: string };

function slugifyHeading(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `doc-sec-${index}-${base || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function parseTableAlignments(line: string): ("left" | "center" | "right")[] {
  return splitTableRow(line).map((cell) => {
    const starts = cell.startsWith(":");
    const ends = cell.endsWith(":");
    if (starts && ends) return "center";
    if (ends) return "right";
    return "left";
  });
}

export function parseMarkdownBlocks(markdown: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly headings: readonly DocHeading[];
} {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  const headings: DocHeading[] = [];

  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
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

    // Headings (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      const id = slugifyHeading(text, headingCounter);
      headings.push({ id, level, text });
      blocks.push({ type: "heading", level, id, text });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes("|")) break;
        rows.push(splitTableRow(rowTrimmed));
        i += 1;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const curr = lines[i];
        const currTrimmed = curr.trim();
        if (/^[-*]\s+/.test(currTrimmed)) {
          items.push(currTrimmed.replace(/^[-*]\s+/, ""));
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(curr)) {
          items.push(currTrimmed.replace(/^[-*]\s+/, ""));
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const curr = lines[i];
        const currTrimmed = curr.trim();
        if (/^\d+\.\s+/.test(currTrimmed)) {
          items.push(currTrimmed.replace(/^\d+\.\s+/, ""));
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(curr) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} — ${currTrimmed.replace(/^[-*]\s+/, "")}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nextTrimmed = lines[i].trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith("```") ||
        /^(#{1,3})\s+/.test(nextTrimmed) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed) ||
        /^[-*]\s+/.test(nextTrimmed) ||
        /^\d+\.\s+/.test(nextTrimmed) ||
        (nextTrimmed.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return { blocks, headings };
}

/**
 * Pure React JSX inline formatter (`code`, **bold**, *italic*) — strictly declarative React elements.
 */
function renderInlineNodes(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRe.exec(text);
  let tokenCounter = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const raw = match[0];
    tokenCounter += 1;
    const key = `${keyPrefix}-${tokenCounter}`;

    if (raw.startsWith("`") && raw.endsWith("`")) {
      nodes.push(
        <code key={key} className="docs-inline-code">
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      nodes.push(
        <strong key={key} className="docs-inline-strong">
          {renderInlineNodes(raw.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      nodes.push(
        <em key={key} className="docs-inline-em">
          {raw.slice(1, -1)}
        </em>,
      );
    } else {
      nodes.push(raw);
    }

    lastIdx = match.index + raw.length;
    match = tokenRe.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

export default function ProjectDocsDrawer({ open, onClose, locale }: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const contentPaneRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const parsed = useMemo(() => parseMarkdownBlocks(activeDoc.markdown), [activeDoc.markdown]);
  const tocHeadings = useMemo(
    () => parsed.headings.filter((h) => h.level === 2 || h.level === 3),
    [parsed.headings],
  );

  // Pause background WebGL stage cleanly when drawer is open (0% GPU burn while reading!)
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (open) {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    }
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [open]);

  // Escape key closes drawer cleanly
  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Reset scroll position when switching documents
  useEffect(() => {
    if (contentPaneRef.current) {
      contentPaneRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (headingId: string) => {
    const pane = contentPaneRef.current;
    if (!pane) return;
    const target = document.getElementById(headingId);
    if (target) {
      const offsetTop = target.offsetTop - pane.offsetTop - 16;
      pane.scrollTo({ top: Math.max(0, offsetTop), behavior: "smooth" });
    }
  };

  const isVi = locale === "vi";

  return createPortal(
    <div
      className="project-docs-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="project-docs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-docs-title"
        data-testid="project-docs-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dossier Masthead */}
        <div className="docs-modal-header">
          <div className="docs-header-brand">
            <div className="docs-emblem" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <path
                  d="M4 5.5C4 4.4 4.9 3.5 6 3.5H14.5L20 9V18.5C20 19.6 19.1 20.5 18 20.5H6C4.9 20.5 4 19.6 4 18.5V5.5Z"
                  stroke="#1E3A8A"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M14 3.5V9.5H20" stroke="#9A742C" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M7.5 13H16.5M7.5 16.5H13.5" stroke="#047857" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </div>
            <div className="docs-header-titles">
              <h2 id="project-docs-title">
                {isVi
                  ? "Hồ Sơ Kiến Trúc & Tài Liệu Kỹ Thuật — Aegis Zero-Trust IAM"
                  : "Engineering Dossier & Documentation — Aegis Zero-Trust IAM"}
              </h2>
              <div className="docs-header-meta">
                <span className="docs-file-chip mono-text">{activeDoc.fileName}</span>
                <span className="docs-subtitle-text">
                  {isVi ? activeDoc.subtitleVi : activeDoc.subtitleEn}
                </span>
              </div>
            </div>
          </div>

          <div className="docs-header-actions">
            <button
              type="button"
              className="docs-action-btn"
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? "Đã sao chép .md"
                  : "Copied Markdown"
                : isVi
                  ? "Sao chép Markdown"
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
        </div>

        {/* 4 Standalone Markdown Document Tabs */}
        <div className="docs-tab-bar" role="tablist" aria-label="Documentation chapters">
          {PROJECT_DOCS.map((doc, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`project-docs-tab-${idx}`}
                className={`docs-tab-btn ${isActive ? "active" : ""}`}
                onClick={() => setActiveIndex(idx)}
              >
                <span className="docs-tab-label">
                  {isVi ? doc.tabLabelVi : doc.tabLabelEn}
                </span>
                <span className="docs-tab-file mono-text">{doc.fileName.replace("docs/", "")}</span>
              </button>
            );
          })}
        </div>

        {/* Two-Column Body: Quick Section Jump + Pure JSX Markdown Reader */}
        <div className="docs-body-grid">
          <nav
            className="docs-toc-rail"
            aria-label={isVi ? "Mục lục nhanh" : "Quick section jump"}
          >
            <div className="docs-toc-kicker">
              {isVi ? "CHUYỂN NHANH MỤC" : "QUICK SECTION JUMP"}
            </div>
            <ul className="docs-toc-list">
              {tocHeadings.map((h) => (
                <li key={h.id} className={h.level === 3 ? "docs-toc-sub" : undefined}>
                  <button
                    type="button"
                    className="docs-toc-btn"
                    onClick={() => handleJumpToSection(h.id)}
                  >
                    {h.text.replace(/`/g, "")}
                  </button>
                </li>
              ))}
            </ul>
            <div className="docs-gpu-badge mono-text">
              {isVi ? "WebGL Nền: ĐÃ TẠM DỪNG (0% GPU)" : "Background WebGL: PAUSED (0% GPU)"}
            </div>
          </nav>

          <article
            ref={contentPaneRef}
            className="docs-content-pane"
            tabIndex={0}
          >
            {parsed.blocks.map((block, blockIdx) => {
              const bKey = `${activeDoc.id}-b-${blockIdx}`;
              if (block.type === "heading") {
                if (block.level === 1) {
                  return (
                    <h1 key={bKey} id={block.id} className="docs-md-h1">
                      {renderInlineNodes(block.text, bKey)}
                    </h1>
                  );
                }
                if (block.level === 2) {
                  return (
                    <h2 key={bKey} id={block.id} className="docs-md-h2">
                      {renderInlineNodes(block.text, bKey)}
                    </h2>
                  );
                }
                return (
                  <h3 key={bKey} id={block.id} className="docs-md-h3">
                    {renderInlineNodes(block.text, bKey)}
                  </h3>
                );
              }

              if (block.type === "hr") {
                return <hr key={bKey} className="docs-md-hr" />;
              }

              if (block.type === "code") {
                return (
                  <div key={bKey} className="docs-code-block">
                    <div className="docs-code-lang mono-text">{block.language}</div>
                    <pre className="docs-code-pre">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }

              if (block.type === "table") {
                return (
                  <div key={bKey} className="docs-table-wrap">
                    <table className="docs-md-table">
                      <thead>
                        <tr>
                          {block.headers.map((head, hIdx) => (
                            <th
                              key={`${bKey}-th-${hIdx}`}
                              style={{ textAlign: block.alignments[hIdx] ?? "left" }}
                            >
                              {renderInlineNodes(head, `${bKey}-th-${hIdx}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={`${bKey}-tr-${rIdx}`}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={`${bKey}-td-${rIdx}-${cIdx}`}
                                style={{ textAlign: block.alignments[cIdx] ?? "left" }}
                              >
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

              if (block.type === "ul") {
                return (
                  <ul key={bKey} className="docs-md-ul">
                    {block.items.map((item, itemIdx) => (
                      <li key={`${bKey}-ul-${itemIdx}`}>
                        {renderInlineNodes(item, `${bKey}-ul-${itemIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              }

              if (block.type === "ol") {
                return (
                  <ol key={bKey} className="docs-md-ol">
                    {block.items.map((item, itemIdx) => (
                      <li key={`${bKey}-ol-${itemIdx}`}>
                        {renderInlineNodes(item, `${bKey}-ol-${itemIdx}`)}
                      </li>
                    ))}
                  </ol>
                );
              }

              return (
                <p key={bKey} className="docs-md-p">
                  {renderInlineNodes(block.text, bKey)}
                </p>
              );
            })}
          </article>
        </div>
      </div>
    </div>,
    document.body,
  );
}
