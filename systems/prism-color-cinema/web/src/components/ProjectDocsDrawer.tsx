import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import docOverview from "../../docs/01-project-overview.md?raw";
import docUserGuide from "../../docs/02-user-guide.md?raw";
import docTechArch from "../../docs/03-tech-architecture.md?raw";
import docSkills from "../../docs/04-engineering-skills.md?raw";
import { Lang } from "../i18n/translations";

export interface ProjectDocItem {
  readonly id: string;
  readonly code: string;
  readonly fileName: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocItem[] = [
  {
    id: "overview",
    code: "01",
    fileName: "docs/01-project-overview.md",
    tabLabelVi: "01 T\u1ED5ng Quan",
    tabLabelEn: "01 Overview",
    subtitleVi: "B\u00E0i to\u00E1n DI, ACES 2.0 & Th\u1EBF Gi\u1EDBi S\u1ED1ng 3D",
    subtitleEn: "DI Domain Problem, ACES 2.0 & Living World Actors",
    content: docOverview,
  },
  {
    id: "guide",
    code: "02",
    fileName: "docs/02-user-guide.md",
    tabLabelVi: "02 H\u01B0\u1EDBng D\u1EABn",
    tabLabelEn: "02 User Guide",
    subtitleVi: "G\u00F3c m\u00E1y 3D, 4 pha di\u1EC5n ho\u1EA1t & xu\u1EA5t LUT .cube",
    subtitleEn: "3D Stage Controls, 4 Choreography Phases & LUT Export",
    content: docUserGuide,
  },
  {
    id: "tech",
    code: "03",
    fileName: "docs/03-tech-architecture.md",
    tabLabelVi: "03 C\u00F4ng Ngh\u1EC7",
    tabLabelEn: "03 Tech Stack",
    subtitleVi: "Ki\u1EBFn tr\u00FAc Monorepo, 5 GLSL Shader, 60 FPS & OWASP CSP",
    subtitleEn: "Monorepo Stack, 5 GLSL Shaders, 60 FPS & OWASP CSP",
    content: docTechArch,
  },
  {
    id: "skills",
    code: "04",
    fileName: "docs/04-engineering-skills.md",
    tabLabelVi: "04 K\u1EF9 N\u0103ng",
    tabLabelEn: "04 Skills",
    subtitleVi: "Ma tr\u1EADn n\u0103ng l\u1EF1c Solution Architect & Master Engineer",
    subtitleEn: "Solution Architect & Master Engineering Skills Matrix",
    content: docSkills,
  },
] as const;

interface SectionAnchor {
  readonly id: string;
  readonly level: number;
  readonly text: string;
}

type MdBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly anchorId: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "code"; readonly lang: string; readonly code: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "hr" }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] };

function slugifyHeading(raw: string, index: number): string {
  const ascii = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `doc-sec-${index}-${ascii || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseMarkdownBlocks(markdown: string): {
  readonly blocks: readonly MdBlock[];
  readonly sections: readonly SectionAnchor[];
} {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  const sections: SectionAnchor[] = [];
  let i = 0;
  let headingCounter = 0;

  const isBlockBoundary = (line: string): boolean => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (/^#{1,4}\s+/.test(trimmed)) return true;
    if (/^```/.test(trimmed)) return true;
    if (/^---+$/.test(trimmed)) return true;
    if (/^>\s?/.test(trimmed)) return true;
    if (/^[-*]\s+/.test(trimmed)) return true;
    if (/^\d+\.\s+/.test(trimmed)) return true;
    return false;
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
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

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingCounter += 1;
      const anchorId = slugifyHeading(text, headingCounter);
      blocks.push({ type: "heading", level, text, anchorId });
      if (level === 2 || level === 3) {
        const cleanTocLabel = text.replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
        sections.push({ id: anchorId, level, text: cleanTocLabel });
      }
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Pipe table (header + separator + body rows)
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim().length > 0) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered list (supports 2-space nested continuation lines as flat items cleanly)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const itemMatch = /^[-*]\s+(.+)$/.exec(cur);
        if (itemMatch) {
          items.push(itemMatch[1]);
          i += 1;
        } else if (cur.length > 0 && /^\s{2,}/.test(lines[i]) && items.length > 0) {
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
        const itemMatch = /^\d+\.\s+(.+)$/.exec(cur);
        if (itemMatch) {
          items.push(itemMatch[1]);
          i += 1;
        } else if (cur.length > 0 && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      !isBlockBoundary(lines[i]) &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return { blocks, sections };
}

function isSafeHref(rawHref: string): boolean {
  const trimmed = rawHref.trim().toLowerCase();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("#");
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-t-${tokenIdx}`;
    tokenIdx += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="pdocs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="pdocs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const isExternal = linkMatch[2].startsWith("http");
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            className="pdocs-link"
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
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

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly lang: Lang;
  readonly onClose: () => void;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({ isOpen, lang, onClose }) => {
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  // Pause background WebGL2 render loop while reading documentation (0% GPU burn)
  useEffect(() => {
    if (!isOpen) return;
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [isOpen]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  const activeDoc = PROJECT_DOCS[activeTabIdx] ?? PROJECT_DOCS[0];

  const parsed = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTabIdx]);

  if (!isOpen || typeof document === "undefined") {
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

  const handleJumpToSection = (anchorId: string) => {
    const targetEl = document.getElementById(anchorId);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const drawerNode = (
    <div
      className="pdocs-backdrop"
      role="presentation"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="pdocs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={lang === "vi" ? "T\u00E0i Li\u1EC7u D\u1EF1 \u00C1n Prism Color Cinema" : "Prism Color Cinema Engineering Dossier"}
        data-testid="project-docs-drawer"
      >
        {/* Top Modal Header */}
        <header className="pdocs-header">
          <div className="pdocs-title-block">
            <div className="pdocs-title-row">
              <span className="pdocs-badge">DOSSIER v4.0</span>
              <h2 className="pdocs-heading">
                {lang === "vi"
                  ? "T\u00E0i Li\u1EC7u K\u1EF9 Thu\u1EADt & H\u01B0\u1EDBng D\u1EABn S\u1EED D\u1EE5ng"
                  : "Prism Color Cinema - Engineering Dossier"}
              </h2>
            </div>
            <p className="pdocs-sub">
              <span className="mono-val">{activeDoc.fileName}</span>
              <span> · </span>
              <span>{lang === "vi" ? activeDoc.subtitleVi : activeDoc.subtitleEn}</span>
            </p>
          </div>

          <div className="pdocs-header-actions">
            <button
              type="button"
              className={`pdocs-action-btn ${copied ? "copied" : ""}`}
              onClick={handleCopyMarkdown}
            >
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <rect x="5" y="5" width="8.5" height="9" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M11 5V3.2A1.2 1.2 0 0 0 9.8 2H3.2A1.2 1.2 0 0 0 2 3.2v6.6A1.2 1.2 0 0 0 3.2 11H5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              <span>
                {copied
                  ? lang === "vi"
                    ? "\u0110\u00E3 ch\u00E9p MD"
                    : "Copied MD"
                  : lang === "vi"
                    ? "Ch\u00E9p Markdown"
                    : "Copy Markdown"}
              </span>
            </button>
            <button
              type="button"
              className="pdocs-close-btn"
              onClick={onClose}
              aria-label={lang === "vi" ? "\u0110\u00F3ng t\u00E0i li\u1EC7u" : "Close documentation"}
            >
              ESC
            </button>
          </div>
        </header>

        {/* 4 Standalone Document Tabs */}
        <nav className="pdocs-tab-bar" role="tablist" aria-label="Project documentation chapters">
          {PROJECT_DOCS.map((doc, idx) => {
            const isSelected = idx === activeTabIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${idx}`}
                className={`pdocs-tab-btn ${isSelected ? "active" : ""}`}
                onClick={() => setActiveTabIdx(idx)}
              >
                {lang === "vi" ? doc.tabLabelVi : doc.tabLabelEn}
              </button>
            );
          })}
        </nav>

        {/* Main Body: Quick Section Jump Rail + Pure React JSX Markdown Viewport */}
        <div className="pdocs-body-grid">
          <aside className="pdocs-toc-rail scroll-contain" aria-label="Quick section jump">
            <div className="pdocs-toc-title">
              {lang === "vi" ? "M\u1EE4C L\u1EE4C NHANH" : "SECTION JUMP"}
            </div>
            <div className="pdocs-toc-list">
              {parsed.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className={`pdocs-toc-item level-${sec.level}`}
                  onClick={() => handleJumpToSection(sec.id)}
                >
                  {sec.text}
                </button>
              ))}
            </div>
            <div className="pdocs-gpu-note">
              {lang === "vi"
                ? "WebGL2 n\u1EC1n \u0111\u00E3 t\u1EA1m d\u1EEBng (0% GPU)"
                : "Background WebGL2 paused (0% GPU)"}
            </div>
          </aside>

          <article ref={scrollBodyRef} className="pdocs-content scroll-contain">
            {parsed.blocks.map((block, bIdx) => {
              const bKey = `${activeDoc.id}-b-${bIdx}`;
              if (block.type === "heading") {
                const children = renderInlineMarkdown(block.text, bKey);
                if (block.level === 1) {
                  return (
                    <h1 key={bKey} id={block.anchorId} className="pdocs-h1">
                      {children}
                    </h1>
                  );
                }
                if (block.level === 2) {
                  return (
                    <h2 key={bKey} id={block.anchorId} className="pdocs-h2">
                      {children}
                    </h2>
                  );
                }
                if (block.level === 3) {
                  return (
                    <h3 key={bKey} id={block.anchorId} className="pdocs-h3">
                      {children}
                    </h3>
                  );
                }
                return (
                  <h4 key={bKey} id={block.anchorId} className="pdocs-h4">
                    {children}
                  </h4>
                );
              }
              if (block.type === "hr") {
                return <hr key={bKey} className="pdocs-hr" />;
              }
              if (block.type === "paragraph") {
                return (
                  <p key={bKey} className="pdocs-p">
                    {renderInlineMarkdown(block.text, bKey)}
                  </p>
                );
              }
              if (block.type === "blockquote") {
                return (
                  <blockquote key={bKey} className="pdocs-quote">
                    {block.lines.map((line, qIdx) => (
                      <p key={`${bKey}-q-${qIdx}`}>{renderInlineMarkdown(line, `${bKey}-q-${qIdx}`)}</p>
                    ))}
                  </blockquote>
                );
              }
              if (block.type === "code") {
                return (
                  <div key={bKey} className="pdocs-code-wrap">
                    <div className="pdocs-code-lang">{block.lang}</div>
                    <pre className="pdocs-pre">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }
              if (block.type === "ul") {
                return (
                  <ul key={bKey} className="pdocs-list">
                    {block.items.map((item, itIdx) => (
                      <li key={`${bKey}-li-${itIdx}`}>
                        {renderInlineMarkdown(item, `${bKey}-li-${itIdx}`)}
                      </li>
                    ))}
                  </ul>
                );
              }
              if (block.type === "ol") {
                return (
                  <ol key={bKey} className="pdocs-list ordered">
                    {block.items.map((item, itIdx) => (
                      <li key={`${bKey}-oli-${itIdx}`}>
                        {renderInlineMarkdown(item, `${bKey}-oli-${itIdx}`)}
                      </li>
                    ))}
                  </ol>
                );
              }
              return (
                <div key={bKey} className="pdocs-table-wrap">
                  <table className="pdocs-table">
                    <thead>
                      <tr>
                        {block.headers.map((h, hIdx) => (
                          <th key={`${bKey}-th-${hIdx}`}>{renderInlineMarkdown(h, `${bKey}-th-${hIdx}`)}</th>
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
            })}
          </article>
        </div>
      </section>
    </div>
  );

  return createPortal(drawerNode, document.body);
};

export default ProjectDocsDrawer;
