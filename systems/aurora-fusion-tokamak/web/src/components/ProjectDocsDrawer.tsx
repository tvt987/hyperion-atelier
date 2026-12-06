import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "../i18n/translations";
import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";

export interface ProjectDocEntry {
  readonly id: string;
  readonly code: "01" | "02" | "03" | "04";
  readonly filePath: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    code: "01",
    filePath: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    titleVi: "Tổng Quan Dự Án & Bài Toán Nhiệt Hạch",
    titleEn: "Project Overview & Fusion Domain",
    content: overviewDoc,
  },
  {
    id: "user-guide",
    code: "02",
    filePath: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    titleVi: "Hướng Dẫn Vận Hành Sân Khấu 3D & Lab",
    titleEn: "Interactive 3D Stage & Lab User Guide",
    content: userGuideDoc,
  },
  {
    id: "tech-architecture",
    code: "03",
    filePath: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Tech Arch",
    titleVi: "Công Nghệ, WebGPU 50K & Chống Lag 60 FPS",
    titleEn: "Tech Stack, WebGPU 50K & 60 FPS Engine",
    content: techArchDoc,
  },
  {
    id: "engineering-skills",
    code: "04",
    filePath: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Skills",
    titleVi: "Ma Trận Năng Lực Solution Architect",
    titleEn: "Engineering & Solution Architect Matrix",
    content: skillsDoc,
  },
] as const;

export interface MarkdownSectionAnchor {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

export type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "code"; readonly language: string; readonly code: string }
  | { readonly type: "hr" }
  | { readonly type: "list"; readonly ordered: boolean; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> };

function slugifyHeading(raw: string, idx: number): string {
  const cleaned = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `doc-sec-${idx}-${cleaned || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  if (!t.includes("|") || !t.includes("-")) return false;
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(t);
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim();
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

    // Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      blocks.push({
        type: "heading",
        level,
        id: slugifyHeading(text, headingCounter),
        text,
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        const content = lines[i].trim().replace(/^>\s?/, "");
        if (content) quoteLines.push(content);
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // GFM Table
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
      while (i < lines.length) {
        const itemLine = lines[i].trim();
        if (/^[-*]\s+/.test(itemLine)) {
          items.push(itemLine.replace(/^[-*]\s+/, ""));
          i += 1;
        } else if (
          lines[i].startsWith("  ") &&
          itemLine &&
          !itemLine.startsWith("```") &&
          items.length > 0
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${itemLine}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const itemLine = lines[i].trim();
        if (/^\d+\.\s+/.test(itemLine)) {
          items.push(itemLine.replace(/^\d+\.\s+/, ""));
          i += 1;
        } else if (
          lines[i].startsWith("  ") &&
          itemLine &&
          !itemLine.startsWith("```") &&
          items.length > 0
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${itemLine}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("```") ||
        next.startsWith(">") ||
        /^(-{3,}|\*{3,})$/.test(next) ||
        /^[-*]\s+/.test(next) ||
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

  return blocks;
}

export function extractMarkdownSections(blocks: readonly MarkdownBlock[]): MarkdownSectionAnchor[] {
  const sections: MarkdownSectionAnchor[] = [];
  for (const block of blocks) {
    if (block.type === "heading" && block.level === 2) {
      sections.push({ id: block.id, text: block.text, level: block.level });
    }
  }
  return sections;
}

function isSafeExternalUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.startsWith("https://") || lower.startsWith("http://");
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  let tokenIdx = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="docs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="docs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="docs-em">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("[")) {
      const linkParts = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkParts) {
        const [, label, href] = linkParts;
        if (isSafeExternalUrl(href)) {
          nodes.push(
            <a
              key={key}
              href={href.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="docs-link"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    }

    lastIdx = match.index + token.length;
    match = pattern.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  open,
  onClose,
  locale,
}) => {
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTabIdx] ?? PROJECT_DOCS[0];

  const parsedBlocks = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content],
  );
  const sectionAnchors = useMemo(
    () => extractMarkdownSections(parsedBlocks),
    [parsedBlocks],
  );

  // Pause background WebGL stage cleanly (0% GPU while reading) and restore on close
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }),
    );
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(
        new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }),
      );
    };
  }, [open, onClose]);

  useEffect(() => {
    setCopied(false);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activeTabIdx]);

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
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  if (!open || typeof document === "undefined") return null;

  const isVi = locale === "vi";

  return createPortal(
    <div
      className="docs-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="docs-drawer-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? "Hồ Sơ Tài Liệu Kỹ Thuật Dự Án" : "Project Technical Documentation Dossier"}
        data-testid="project-docs-drawer"
      >
        {/* Top Dossier Header */}
        <header className="docs-drawer-head">
          <div className="docs-head-title-wrap">
            <span className="docs-eyebrow mono">
              AURORA FUSION · {activeDoc.filePath}
            </span>
            <h2>{isVi ? activeDoc.titleVi : activeDoc.titleEn}</h2>
          </div>

          <div className="docs-head-actions">
            <span className="docs-gpu-pill mono">
              {isVi ? "WebGL Tạm Dừng (0% GPU)" : "WebGL Paused (0% GPU)"}
            </span>
            <button
              type="button"
              className="btn btn-xs btn-cyan"
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? "Đã Sao Chép"
                  : "Copied .md"
                : isVi
                  ? "Chép Markdown"
                  : "Copy Markdown"}
            </button>
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC · {isVi ? "Đóng" : "Close"}
            </button>
          </div>
        </header>

        {/* 4 Standalone Document Tabs */}
        <nav
          className="docs-tabbar"
          role="tablist"
          aria-label={isVi ? "4 Tài Liệu Dự Án" : "4 Project Documents"}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const isActive = idx === activeTabIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`project-docs-tab-${idx}`}
                className={`docs-tab-btn ${isActive ? "docs-tab-active" : ""}`}
                onClick={() => setActiveTabIdx(idx)}
              >
                <span className="docs-tab-code mono">{doc.code}</span>
                <span>{isVi ? doc.tabLabelVi.slice(3) : doc.tabLabelEn.slice(3)}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick Section Jump Bar */}
        {sectionAnchors.length > 0 && (
          <div className="docs-jump-bar" aria-label={isVi ? "Nhảy nhanh mục" : "Quick section jump"}>
            <span className="docs-jump-label mono">
              {isVi ? "MỤC NHANH" : "JUMP TO"}
            </span>
            <div className="docs-jump-pills">
              {sectionAnchors.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="docs-jump-pill"
                  onClick={() => handleJumpToSection(sec.id)}
                >
                  {sec.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Pure-React JSX Markdown Body */}
        <article ref={scrollBodyRef} className="docs-article-body">
          {parsedBlocks.map((block, bIdx) => {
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
                    {block.lines.map((ql, qIdx) => (
                      <p key={`${bKey}-q-${qIdx}`}>
                        {renderInlineMarkdown(ql, `${bKey}-q-${qIdx}`)}
                      </p>
                    ))}
                  </blockquote>
                );
              case "code":
                return (
                  <div key={bKey} className="docs-code-wrap">
                    {block.language && (
                      <span className="docs-code-lang mono">{block.language}</span>
                    )}
                    <pre className="docs-code-block">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              case "hr":
                return <hr key={bKey} className="docs-hr" />;
              case "list":
                if (block.ordered) {
                  return (
                    <ol key={bKey} className="docs-list docs-ol">
                      {block.items.map((item, liIdx) => (
                        <li key={`${bKey}-li-${liIdx}`}>
                          {renderInlineMarkdown(item, `${bKey}-li-${liIdx}`)}
                        </li>
                      ))}
                    </ol>
                  );
                }
                return (
                  <ul key={bKey} className="docs-list">
                    {block.items.map((item, liIdx) => (
                      <li key={`${bKey}-li-${liIdx}`}>
                        {renderInlineMarkdown(item, `${bKey}-li-${liIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              case "table":
                return (
                  <div key={bKey} className="docs-table-wrap">
                    <table className="docs-table">
                      <thead>
                        <tr>
                          {block.headers.map((hCell, hIdx) => (
                            <th key={`${bKey}-th-${hIdx}`}>
                              {renderInlineMarkdown(hCell, `${bKey}-th-${hIdx}`)}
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
            }
          })}
        </article>
      </section>
    </div>,
    document.body,
  );
};

export default ProjectDocsDrawer;
