import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PROJECT_DOCS,
  extractDocSections,
  slugifyHeading,
} from "../docs/projectDocsData";
import type { Lang, Translations } from "../i18n/translations";

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly lang: Lang;
  readonly t: Translations;
}

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("#")
  );
}

/**
 * Pure React JSX inline Markdown renderer (code, bold, italic, safe links).
 * Zero raw HTML string injection.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe =
    /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*\s][^*]*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRe.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-i-${partIdx}`;
    partIdx += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="docs-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key}>
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const external = !linkMatch[2].startsWith("#");
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            className="docs-inline-link"
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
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

    lastIndex = match.index + token.length;
    match = tokenRe.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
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

function renderMarkdownBlocks(markdown: string, docKey: string): React.ReactNode[] {
  const lines = markdown.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const langTag = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const key = `${docKey}-code-${blockIdx}`;
      blockIdx += 1;
      blocks.push(
        <div key={key} className="docs-code-wrap">
          {langTag && <div className="docs-code-lang">{langTag.toUpperCase()}</div>}
          <pre className="docs-code-block">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      const key = `${docKey}-hr-${blockIdx}`;
      blockIdx += 1;
      blocks.push(<hr key={key} className="docs-hr" />);
      i += 1;
      continue;
    }

    // Headings (# to ####)
    const headingMatch = /^(#{1,4})\s+(.+?)\s*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingRaw = headingMatch[2];
      const plainHeading = headingRaw.replace(/\*\*/g, "").replace(/`/g, "").trim();
      const key = `${docKey}-h-${blockIdx}`;
      blockIdx += 1;
      let anchorId: string | undefined;
      if (level === 2 || level === 3) {
        anchorId = slugifyHeading(plainHeading, headingCounter);
        headingCounter += 1;
      }

      if (level === 1) {
        blocks.push(
          <h1 key={key} className="docs-h1">
            {renderInline(headingRaw, key)}
          </h1>,
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={key} id={anchorId} className="docs-h2">
            {renderInline(headingRaw, key)}
          </h2>,
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={key} id={anchorId} className="docs-h3">
            {renderInline(headingRaw, key)}
          </h3>,
        );
      } else {
        blocks.push(
          <h4 key={key} className="docs-h4">
            {renderInline(headingRaw, key)}
          </h4>,
        );
      }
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
      const key = `${docKey}-q-${blockIdx}`;
      blockIdx += 1;
      blocks.push(
        <blockquote key={key} className="docs-quote">
          {renderInline(quoteLines.join(" "), key)}
        </blockquote>,
      );
      continue;
    }

    // GFM Markdown Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(rawLine);
      i += 2;
      const rows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        lines[i].trim().includes("|")
      ) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const key = `${docKey}-tbl-${blockIdx}`;
      blockIdx += 1;
      blocks.push(
        <div key={key} className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>
                    {renderInline(h, `${key}-th-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {headers.map((_, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInline(row[cIdx] ?? "", `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const curr = lines[i].trim();
        if (/^[-*]\s+/.test(curr)) {
          items.push(curr.replace(/^[-*]\s+/, ""));
          i += 1;
        } else if (
          curr !== "" &&
          lines[i].startsWith("  ") &&
          !/^[-*]\s+/.test(curr) &&
          !/^\d+\.\s+/.test(curr) &&
          items.length > 0
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${curr}`;
          i += 1;
        } else {
          break;
        }
      }
      const key = `${docKey}-ul-${blockIdx}`;
      blockIdx += 1;
      blocks.push(
        <ul key={key} className="docs-ul">
          {items.map((item, idx) => (
            <li key={`${key}-li-${idx}`}>
              {renderInline(item, `${key}-li-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: Array<{ main: string; sub: string[] }> = [];
      while (i < lines.length) {
        const lineText = lines[i];
        const curr = lineText.trim();
        if (/^\d+\.\s+/.test(curr)) {
          items.push({ main: curr.replace(/^\d+\.\s+/, ""), sub: [] });
          i += 1;
        } else if (
          curr !== "" &&
          lineText.startsWith("  ") &&
          /^[-*]\s+/.test(curr) &&
          items.length > 0
        ) {
          items[items.length - 1].sub.push(curr.replace(/^[-*]\s+/, ""));
          i += 1;
        } else if (
          curr !== "" &&
          lineText.startsWith("  ") &&
          items.length > 0
        ) {
          items[items.length - 1].main = `${items[items.length - 1].main} ${curr}`;
          i += 1;
        } else {
          break;
        }
      }
      const key = `${docKey}-ol-${blockIdx}`;
      blockIdx += 1;
      blocks.push(
        <ol key={key} className="docs-ol">
          {items.map((item, idx) => (
            <li key={`${key}-oli-${idx}`}>
              <span>{renderInline(item.main, `${key}-oli-${idx}`)}</span>
              {item.sub.length > 0 && (
                <ul className="docs-ul docs-ul--nested">
                  {item.sub.map((s, sIdx) => (
                    <li key={`${key}-oli-${idx}-s-${sIdx}`}>
                      {renderInline(s, `${key}-oli-${idx}-s-${sIdx}`)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curr = lines[i].trim();
      if (
        curr === "" ||
        curr.startsWith("```") ||
        /^(#{1,4})\s+/.test(curr) ||
        curr.startsWith(">") ||
        /^[-*_]{3,}$/.test(curr) ||
        /^[-*]\s+/.test(curr) ||
        /^\d+\.\s+/.test(curr) ||
        (curr.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curr);
      i += 1;
    }
    if (paraLines.length === 0) {
      paraLines.push(trimmed);
      i += 1;
    }
    const key = `${docKey}-p-${blockIdx}`;
    blockIdx += 1;
    blocks.push(
      <p key={key} className="docs-p">
        {renderInline(paraLines.join(" "), key)}
      </p>,
    );
  }

  return blocks;
}

const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  isOpen,
  onClose,
  lang,
  t,
}) => {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTab] ?? PROJECT_DOCS[0];

  const sections = useMemo(
    () => extractDocSections(activeDoc.content),
    [activeDoc.content],
  );

  const renderedBlocks = useMemo(
    () => renderMarkdownBlocks(activeDoc.content, activeDoc.id),
    [activeDoc.content, activeDoc.id],
  );

  // Dispatch tvt:pause-bg-webgl so background Three.js stage uses 0% GPU while reading
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: isOpen } }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }),
      );
    };
  }, [isOpen]);

  // Escape key closes drawer cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      closeBtnRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    setCopied(false);
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const handleCopyMarkdown = useCallback(async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(activeDoc.content);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard blocked in restricted context; fail quietly without console error
    }
  }, [activeDoc.content]);

  const handleJumpSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  if (!isOpen || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="docs-drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="docs-drawer-shell"
        role="dialog"
        aria-modal="true"
        aria-label={t.docs.modalTitle}
        data-testid="project-docs-drawer"
      >
        <div className="docs-drawer-header">
          <div className="docs-drawer-title-group">
            <span className="docs-drawer-eyebrow">{t.docs.eyebrow}</span>
            <h2 className="docs-drawer-title">
              {lang === "vi" ? activeDoc.titleVi : activeDoc.titleEn}
            </h2>
          </div>

          <div className="docs-drawer-actions">
            <span className="docs-file-badge">{activeDoc.filename}</span>
            <button
              type="button"
              className={`docs-action-btn ${copied ? "copied" : ""}`}
              onClick={handleCopyMarkdown}
              data-testid="project-docs-copy-btn"
            >
              {copied ? t.docs.copiedLabel : t.docs.copyLabel}
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="docs-close-btn"
              onClick={onClose}
              aria-label={t.docs.closeLabel}
              data-testid="project-docs-close-btn"
            >
              ESC · {t.docs.closeLabel}
            </button>
          </div>
        </div>

        <div
          className="docs-tabs-bar"
          role="tablist"
          aria-label={t.docs.tabsAriaLabel}
        >
          {PROJECT_DOCS.map((doc) => {
            const selected = activeTab === doc.tabIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`docs-tab-btn ${selected ? "active" : ""}`}
                onClick={() => setActiveTab(doc.tabIndex)}
                data-testid={`project-docs-tab-${doc.tabIndex}`}
              >
                {lang === "vi" ? doc.tabLabelVi : doc.tabLabelEn}
              </button>
            );
          })}
        </div>

        <div className="docs-drawer-workspace">
          <nav
            className="docs-toc-rail"
            aria-label={t.docs.tocTitle}
          >
            <div className="docs-toc-heading">{t.docs.tocTitle}</div>
            <div className="docs-toc-list">
              {sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="docs-toc-item"
                  onClick={() => handleJumpSection(sec.id)}
                >
                  {sec.text}
                </button>
              ))}
            </div>
          </nav>

          <article
            ref={bodyScrollRef}
            className="docs-reader-body"
            tabIndex={0}
          >
            {renderedBlocks}
          </article>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ProjectDocsDrawer;
