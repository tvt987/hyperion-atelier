import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import { tactileAudio } from '../engines/tactileAudio';

export interface ProjectDocEntry {
  id: string;
  code: string;
  fileName: string;
  labelVi: string;
  labelEn: string;
  subtitleVi: string;
  subtitleEn: string;
  content: string;
}

export const PROJECT_DOCS_ENTRIES: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    code: '01',
    fileName: 'docs/01-project-overview.md',
    labelVi: '01 Tổng Quan',
    labelEn: '01 Overview',
    subtitleVi: 'Tầm nhìn Living Portfolio OS, hệ sinh thái 68 app live & ROI',
    subtitleEn: 'Living Portfolio OS vision, 68 live apps ecosystem & ROI',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    code: '02',
    fileName: 'docs/02-user-guide.md',
    labelVi: '02 Hướng Dẫn',
    labelEn: '02 User Guide',
    subtitleVi: 'Điều khiển sân khấu 3D, Constellation, War-Room & Lab Web Worker',
    subtitleEn: 'Hero 3D stage, Constellation, Crisis War-Room & Compute Lab walkthrough',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    code: '03',
    fileName: 'docs/03-tech-architecture.md',
    labelVi: '03 Công Nghệ',
    labelEn: '03 Tech Stack',
    subtitleVi: 'WebGL2 4-Shader, 0 PointLight, SwiftShader 60 FPS & 32-job Matrix CI',
    subtitleEn: 'WebGL2 4-shader pipeline, 0 PointLights, 60 FPS anti-lag & 32-job Matrix CI',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    code: '04',
    fileName: 'docs/04-engineering-skills.md',
    labelVi: '04 Kỹ Năng',
    labelEn: '04 Skills',
    subtitleVi: 'Ma trận năng lực Principal Architect: .NET 10, FastAPI, Three.js, AI & QA',
    subtitleEn: 'Principal Architect matrix: .NET 10, FastAPI, Three.js, Applied AI & QA',
    content: skillsDoc,
  },
];

export interface DocSectionAnchor {
  id: string;
  level: 2 | 3;
  text: string;
}

type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string; anchorId: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' };

function slugifyHeading(text: string, idx: number): string {
  const clean = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `doc-sec-${idx}-${clean || 'section'}`;
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseMarkdownBlocks(markdown: string): {
  blocks: MarkdownBlock[];
  sections: DocSectionAnchor[];
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const sections: DocSectionAnchor[] = [];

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
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = headingMatch[2].trim();
      const anchorId = slugifyHeading(text, headingCounter++);
      blocks.push({ type: 'heading', level, text, anchorId });
      if (level === 2 || level === 3) {
        sections.push({ id: anchorId, level, text });
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Pipe Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrim = lines[i].trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        rows.push(splitTableCells(rowTrim));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const isNested = /^\s{2,}[-*]\s+/.test(lines[i]);
        const itemText = lines[i].replace(/^\s*[-*]\s+/, '').trim();
        items.push(isNested ? `  - ${itemText}` : itemText);
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\s*\d+\.\s+/.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length) {
        if (/^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
          i += 1;
        } else if (/^\s{2,}[-*]\s+/.test(lines[i]) && items.length > 0) {
          const sub = lines[i].replace(/^\s*[-*]\s+/, '').trim();
          items[items.length - 1] = `${items[items.length - 1]}\n${sub}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith('```') ||
        curTrim.startsWith('>') ||
        /^#{1,3}\s+/.test(curTrim) ||
        /^-{3,}$/.test(curTrim) ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        (curTrim.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return { blocks, sections };
}

function isSafeHref(href: string): boolean {
  const clean = href.trim().toLowerCase();
  return (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('./') ||
    clean.startsWith('#')
  );
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(
        <Fragment key={`${keyPrefix}-txt-${tokenIdx++}`}>
          {text.slice(lastIndex, start)}
        </Fragment>
      );
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-code-${tokenIdx++}`}
          className="px-1.5 py-0.5 rounded-md bg-[var(--bg-panel)] border border-[var(--hairline)] font-mono-tech text-[0.86em] text-[var(--accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong
          key={`${keyPrefix}-bold-${tokenIdx++}`}
          className="font-semibold text-[var(--fg-primary)]"
        >
          {renderInlineMarkdown(token.slice(2, -2), `${keyPrefix}-b${tokenIdx}`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em
          key={`${keyPrefix}-em-${tokenIdx++}`}
          className="italic text-[var(--fg-primary)]"
        >
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={`${keyPrefix}-lnk-${tokenIdx++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(
          <Fragment key={`${keyPrefix}-raw-${tokenIdx++}`}>{token}</Fragment>
        );
      }
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <Fragment key={`${keyPrefix}-tail-${tokenIdx++}`}>
        {text.slice(lastIndex)}
      </Fragment>
    );
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  open: boolean;
  lang: 'en' | 'vi';
  onClose: () => void;
}

export function ProjectDocsDrawer({
  open,
  lang,
  onClose,
}: ProjectDocsDrawerProps) {
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const contentPaneRef = useRef<HTMLDivElement | null>(null);

  const activeDoc =
    PROJECT_DOCS_ENTRIES[activeTabIdx] ?? PROJECT_DOCS_ENTRIES[0];

  const parsed = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content]
  );

  // Dispatch tvt:pause-bg-webgl whenever the docs reader is opened or closed
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } })
      );
    };
  }, [open]);

  // Escape key to close drawer
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSelectTab = useCallback((idx: number) => {
    tactileAudio.playTick(1420);
    setActiveTabIdx(idx);
    setCopied(false);
    if (contentPaneRef.current) {
      contentPaneRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleCopyMarkdown = useCallback(() => {
    navigator.clipboard?.writeText(activeDoc.content).catch(() => {});
    tactileAudio.playLatch();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [activeDoc.content]);

  const handleJumpToSection = useCallback((anchorId: string) => {
    tactileAudio.playTick(1340);
    const pane = contentPaneRef.current;
    if (!pane) return;
    const target = pane.querySelector<HTMLElement>(`[id="${anchorId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (!open || typeof document === 'undefined') return null;

  const h2Sections = parsed.sections.filter((s) => s.level === 2);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'vi'
          ? 'Hồ Sơ Tài Liệu Kỹ Thuật Hyperion Atelier v20.0'
          : 'Hyperion Atelier v20.0 Engineering Documentation Dossier'
      }
      data-testid="project-docs-drawer"
      onClick={onClose}
      className="fixed inset-0 z-[110] bg-black/78 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(ev) => ev.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--hairline-strong)',
          color: 'var(--fg-primary)',
        }}
        className="w-full max-w-[1080px] h-[90vh] max-h-[820px] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--hairline)] bg-[var(--bg-panel)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[var(--accent)] font-bold">
              <span
                style={{ backgroundColor: 'var(--signal-ok)' }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span className="truncate">
                WAVE 18 // ENGINEERING DOSSIER · {activeDoc.fileName}
              </span>
            </div>
            <h2 className="font-display text-base sm:text-xl font-extrabold tracking-tight text-[var(--fg-primary)] truncate">
              {lang === 'vi'
                ? 'Hyperion Atelier v20.0 — Hồ Sơ Kiến Trúc & Hướng Dẫn'
                : 'Hyperion Atelier v20.0 — Architecture & Engineering Dossier'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 font-mono-tech text-[11px] shrink-0">
            <button
              type="button"
              data-testid="project-docs-copy"
              onClick={handleCopyMarkdown}
              className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline-strong)] text-[var(--fg-primary)] hover:border-[var(--accent)] font-semibold transition cursor-pointer"
            >
              {copied
                ? lang === 'vi'
                  ? 'Đã Sao Chép'
                  : 'Copied MD'
                : lang === 'vi'
                ? 'Sao Chép MD'
                : 'Copy Markdown'}
            </button>
            <button
              type="button"
              data-testid="project-docs-close"
              onClick={onClose}
              aria-label="Close documentation reader"
              className="px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] hover:border-[var(--hairline-strong)] font-bold transition cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* 4 Standalone Markdown Document Tabs */}
        <div
          role="tablist"
          aria-label={
            lang === 'vi' ? '4 Tài Liệu Dự Án' : '4 Project Documentation Files'
          }
          className="px-4 sm:px-6 py-2.5 border-b border-[var(--hairline)] bg-[var(--bg-elevated)] flex items-center gap-1.5 overflow-x-auto shrink-0 font-mono-tech text-[11px]"
        >
          {PROJECT_DOCS_ENTRIES.map((doc, idx) => {
            const isActive = idx === activeTabIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`project-docs-tab-${idx}`}
                onClick={() => handleSelectTab(idx)}
                style={{
                  backgroundColor: isActive
                    ? 'var(--accent)'
                    : 'var(--bg-panel)',
                  color: isActive ? '#ffffff' : 'var(--fg-secondary)',
                  borderColor: isActive ? 'transparent' : 'var(--hairline)',
                }}
                className="px-3 py-1.5 rounded-full border font-semibold whitespace-nowrap transition cursor-pointer hover:border-[var(--hairline-strong)]"
              >
                {lang === 'vi' ? doc.labelVi : doc.labelEn}
              </button>
            );
          })}
          <span className="hidden lg:inline-block ml-auto text-[10.5px] text-[var(--fg-muted)] truncate pl-3">
            {lang === 'vi' ? activeDoc.subtitleVi : activeDoc.subtitleEn}
          </span>
        </div>

        {/* Mobile / Tablet Quick Section Jump Bar */}
        {h2Sections.length > 0 && (
          <div className="lg:hidden px-4 py-2 border-b border-[var(--hairline)] bg-[var(--bg-panel)] flex items-center gap-1.5 overflow-x-auto shrink-0 font-mono-tech text-[10px]">
            <span className="text-[var(--fg-muted)] uppercase shrink-0 pr-1">
              {lang === 'vi' ? 'Mục:' : 'Jump:'}
            </span>
            {h2Sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleJumpToSection(sec.id)}
                className="px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--hairline)] text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] hover:border-[var(--accent)] whitespace-nowrap transition cursor-pointer"
              >
                {sec.text}
              </button>
            ))}
          </div>
        )}

        {/* Main Split Body: Sticky Desktop TOC + Scrollable Pure-JSX Markdown Reader */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Left Sticky TOC Sidebar (Desktop) */}
          <aside className="hidden lg:flex flex-col border-r border-[var(--hairline)] bg-[var(--bg-panel)] p-4 overflow-y-auto scroll-contain">
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[var(--fg-muted)] font-bold pb-2.5 mb-2 border-b border-[var(--hairline)]">
              {lang === 'vi' ? 'Mục Lục Nhanh' : 'Quick Section Jump'}
            </div>
            <nav
              aria-label="Document sections"
              className="flex flex-col gap-1"
            >
              {h2Sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleJumpToSection(sec.id)}
                  className="text-left px-2.5 py-2 rounded-lg text-[11.5px] leading-snug text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-elevated)] transition cursor-pointer"
                >
                  {sec.text}
                </button>
              ))}
            </nav>

            <div className="mt-auto pt-4 border-t border-[var(--hairline)] font-mono-tech text-[10px] text-[var(--fg-muted)] space-y-1">
              <div>GPU Pause: tvt:pause-bg-webgl</div>
              <div>Renderer: Pure React JSX (0 HTML)</div>
              <div>Source: 4 Standalone Vite ?raw .md</div>
            </div>
          </aside>

          {/* Right Scrollable Article Surface */}
          <article
            ref={contentPaneRef}
            data-testid="project-docs-content"
            className="overflow-y-auto scroll-contain px-4 sm:px-7 py-5 sm:py-6 space-y-4 text-[13.5px] sm:text-[14.5px] leading-relaxed text-[var(--fg-secondary)]"
          >
            {parsed.blocks.map((block, bIdx) => {
              if (block.type === 'heading') {
                if (block.level === 1) {
                  return (
                    <h1
                      key={`h1-${bIdx}`}
                      id={block.anchorId}
                      className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--fg-primary)] pb-2 border-b border-[var(--hairline)]"
                    >
                      {renderInlineMarkdown(block.text, `h1-${bIdx}`)}
                    </h1>
                  );
                }
                if (block.level === 2) {
                  return (
                    <h2
                      key={`h2-${bIdx}`}
                      id={block.anchorId}
                      className="font-display text-base sm:text-lg font-bold text-[var(--fg-primary)] pt-3 scroll-mt-4 flex items-center gap-2"
                    >
                      <span
                        style={{ backgroundColor: 'var(--accent)' }}
                        className="w-1.5 h-4 rounded-full shrink-0"
                      />
                      <span>{renderInlineMarkdown(block.text, `h2-${bIdx}`)}</span>
                    </h2>
                  );
                }
                return (
                  <h3
                    key={`h3-${bIdx}`}
                    id={block.anchorId}
                    className="font-mono-tech text-xs sm:text-sm font-bold uppercase tracking-wide text-[var(--accent)] pt-2 scroll-mt-4"
                  >
                    {renderInlineMarkdown(block.text, `h3-${bIdx}`)}
                  </h3>
                );
              }

              if (block.type === 'hr') {
                return (
                  <hr
                    key={`hr-${bIdx}`}
                    className="border-0 border-t border-[var(--hairline)] my-2"
                  />
                );
              }

              if (block.type === 'blockquote') {
                return (
                  <blockquote
                    key={`bq-${bIdx}`}
                    style={{
                      borderLeftColor: 'var(--accent)',
                      backgroundColor: 'var(--bg-panel)',
                    }}
                    className="border-l-2 rounded-r-xl px-4 py-3 text-[13px] sm:text-[13.5px] text-[var(--fg-primary)] space-y-1"
                  >
                    {block.lines.map((line, lIdx) => (
                      <p key={`bq-${bIdx}-${lIdx}`} className="m-0">
                        {renderInlineMarkdown(line, `bq-${bIdx}-${lIdx}`)}
                      </p>
                    ))}
                  </blockquote>
                );
              }

              if (block.type === 'code') {
                return (
                  <div
                    key={`code-${bIdx}`}
                    className="rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-primary)] overflow-hidden"
                  >
                    {block.lang && (
                      <div className="px-3.5 py-1.5 border-b border-[var(--hairline)] bg-[var(--bg-panel)] font-mono-tech text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                        {block.lang}
                      </div>
                    )}
                    <pre className="m-0 p-3.5 overflow-x-auto font-mono-tech text-[11.5px] sm:text-[12px] leading-relaxed text-[var(--fg-primary)]">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                );
              }

              if (block.type === 'table') {
                return (
                  <div
                    key={`tbl-${bIdx}`}
                    className="overflow-x-auto rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-panel)]"
                  >
                    <table className="w-full border-collapse text-left text-[12px] sm:text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[var(--hairline-strong)] bg-[var(--bg-elevated)]">
                          {block.headers.map((head, hIdx) => (
                            <th
                              key={`th-${bIdx}-${hIdx}`}
                              className="px-3 py-2.5 font-mono-tech text-[10.5px] uppercase tracking-wider font-bold text-[var(--fg-primary)]"
                            >
                              {renderInlineMarkdown(head, `th-${bIdx}-${hIdx}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--hairline)]">
                        {block.rows.map((row, rIdx) => (
                          <tr key={`tr-${bIdx}-${rIdx}`}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={`td-${bIdx}-${rIdx}-${cIdx}`}
                                className="px-3 py-2.5 align-top text-[var(--fg-secondary)]"
                              >
                                {renderInlineMarkdown(
                                  cell,
                                  `td-${bIdx}-${rIdx}-${cIdx}`
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }

              if (block.type === 'ul') {
                return (
                  <ul
                    key={`ul-${bIdx}`}
                    className="space-y-1.5 pl-4 list-disc marker:text-[var(--accent)]"
                  >
                    {block.items.map((item, itIdx) => {
                      const nested = item.startsWith('  - ');
                      return (
                        <li
                          key={`uli-${bIdx}-${itIdx}`}
                          className={nested ? 'ml-4 list-[circle]' : ''}
                        >
                          {renderInlineMarkdown(
                            nested ? item.slice(4) : item,
                            `uli-${bIdx}-${itIdx}`
                          )}
                        </li>
                      );
                    })}
                  </ul>
                );
              }

              if (block.type === 'ol') {
                return (
                  <ol
                    key={`ol-${bIdx}`}
                    className="space-y-2 pl-5 list-decimal marker:font-mono-tech marker:font-bold marker:text-[var(--accent)]"
                  >
                    {block.items.map((item, itIdx) => {
                      const parts = item.split('\n');
                      return (
                        <li key={`oli-${bIdx}-${itIdx}`} className="pl-0.5">
                          <div>
                            {renderInlineMarkdown(parts[0], `oli-${bIdx}-${itIdx}`)}
                          </div>
                          {parts.length > 1 && (
                            <ul className="mt-1 space-y-1 pl-4 list-disc marker:text-[var(--fg-muted)]">
                              {parts.slice(1).map((sub, sIdx) => (
                                <li key={`olis-${bIdx}-${itIdx}-${sIdx}`}>
                                  {renderInlineMarkdown(
                                    sub,
                                    `olis-${bIdx}-${itIdx}-${sIdx}`
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                );
              }

              return (
                <p key={`p-${bIdx}`} className="m-0">
                  {renderInlineMarkdown(block.text, `p-${bIdx}`)}
                </p>
              );
            })}
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}
