import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Language } from '../engine/types';
import '../styles/docsDrawer.css';
import {
  PROJECT_DOCS,
  extractMarkdownToc,
  parseInlineTokens,
  parseMarkdownBlocks,
  type MarkdownBlock
} from '../docs/docsCatalog';

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly lang: Language;
  readonly isDaylight: boolean;
}

function renderInline(text: string, keyPrefix: string) {
  const tokens = parseInlineTokens(text);
  return tokens.map((tok, idx) => {
    const k = `${keyPrefix}-i-${idx}`;
    if (tok.kind === 'bold') {
      return <strong key={k}>{tok.value}</strong>;
    }
    if (tok.kind === 'italic') {
      return <em key={k}>{tok.value}</em>;
    }
    if (tok.kind === 'code') {
      return (
        <code key={k} className="docs-inline-code">
          {tok.value}
        </code>
      );
    }
    if (tok.kind === 'link') {
      return (
        <a
          key={k}
          href={tok.href}
          target="_blank"
          rel="noopener noreferrer"
          className="docs-inline-link"
        >
          {tok.label}
        </a>
      );
    }
    return <Fragment key={k}>{tok.value}</Fragment>;
  });
}

function renderBlock(block: MarkdownBlock, idx: number) {
  const key = `blk-${idx}`;
  switch (block.kind) {
    case 'heading': {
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
    case 'paragraph':
      return (
        <p key={key} className="docs-p">
          {renderInline(block.text, key)}
        </p>
      );
    case 'blockquote':
      return (
        <blockquote key={key} className="docs-blockquote">
          {block.lines.map((line, lIdx) => (
            <p key={`${key}-q-${lIdx}`}>{renderInline(line, `${key}-q-${lIdx}`)}</p>
          ))}
        </blockquote>
      );
    case 'code':
      return (
        <div key={key} className="docs-code-block">
          {block.lang && <div className="docs-code-lang mono">{block.lang}</div>}
          <pre className="docs-pre scroll-contain">
            <code className="mono">{block.content}</code>
          </pre>
        </div>
      );
    case 'ul':
      return (
        <ul key={key} className="docs-list">
          {block.items.map((item, liIdx) => (
            <li key={`${key}-ul-${liIdx}`}>{renderInline(item, `${key}-ul-${liIdx}`)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="docs-list docs-list-ordered">
          {block.items.map((item, liIdx) => (
            <li key={`${key}-ol-${liIdx}`}>{renderInline(item, `${key}-ol-${liIdx}`)}</li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <div key={key} className="docs-table-wrap table-scroll">
          <table className="docs-table">
            <thead>
              <tr>
                {block.headers.map((h, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>{renderInline(h, `${key}-th-${hIdx}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {block.headers.map((_, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInline(row[cIdx] ?? '', `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'hr':
      return <hr key={key} className="docs-hr" />;
  }
}

export default function ProjectDocsDrawer({
  isOpen,
  onClose,
  lang,
  isDaylight
}: ProjectDocsDrawerProps) {
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const articleRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTabIdx] ?? PROJECT_DOCS[0];

  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.raw), [activeDoc.raw]);
  const toc = useMemo(() => extractMarkdownToc(blocks), [blocks]);

  const wordCount = useMemo(() => {
    const words = activeDoc.raw.trim().split(/\s+/).filter(Boolean);
    return words.length;
  }, [activeDoc.raw]);

  // Pause background WebGL whenever Docs Drawer is open (0% GPU while reading!)
  useEffect(() => {
    if (!isOpen) return;
    window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }));
    };
  }, [isOpen]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  // Reset article scroll & TOC highlight when changing tabs
  useEffect(() => {
    if (articleRef.current) {
      articleRef.current.scrollTop = 0;
    }
    setActiveHeadingId(toc[0]?.id ?? '');
    setCopied(false);
  }, [activeTabIdx, toc]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (headingId: string) => {
    setActiveHeadingId(headingId);
    const el = document.getElementById(headingId);
    if (el) {
      el.scrollIntoView({ block: 'start' });
    }
  };

  const isVi = lang === 'vi';

  return createPortal(
    <div
      className={`docs-drawer-backdrop ${isDaylight ? 'theme-daylight' : ''}`}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        className="docs-drawer-shell"
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? 'Tài Liệu Kỹ Thuật Chrono BFT' : 'Chrono BFT Engineering Documentation'}
        data-testid="project-docs-drawer"
      >
        {/* Top Modal Header */}
        <header className="docs-drawer-head">
          <div className="docs-drawer-brand">
            <span className="docs-brand-pill mono">CHRONO-BFT // DOSSIER</span>
            <span className="docs-file-chip mono">{activeDoc.filePath}</span>
          </div>
          <div className="docs-drawer-actions">
            <button
              type="button"
              className={`docs-action-btn mono ${copied ? 'copied' : ''}`}
              onClick={handleCopyMarkdown}
            >
              {copied
                ? isVi
                  ? 'Đã Chép MD'
                  : 'Copied MD'
                : isVi
                  ? 'Chép Markdown'
                  : 'Copy Markdown'}
            </button>
            <button
              type="button"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={isVi ? 'Đóng tài liệu' : 'Close documentation'}
            >
              ESC
            </button>
          </div>
        </header>

        {/* 4 Standalone Document Tabs */}
        <nav
          className="docs-tab-strip"
          role="tablist"
          aria-label={isVi ? 'Danh mục tài liệu dự án' : 'Project documentation sections'}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const active = idx === activeTabIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`project-docs-tab-${idx}`}
                className={`docs-tab-btn ${active ? 'active' : ''}`}
                onClick={() => setActiveTabIdx(idx)}
              >
                <span className="docs-tab-title">{isVi ? doc.tabVi : doc.tabEn}</span>
                <span className="docs-tab-sub mono">
                  {isVi ? doc.subtitleEn : doc.subtitleVi}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Split Body: Quick Section Jump TOC + Pure JSX Markdown Article */}
        <div className="docs-drawer-body">
          <aside className="docs-toc-rail scroll-contain" aria-label={isVi ? 'Mục lục nhanh' : 'Quick section jump'}>
            <div className="docs-toc-heading mono">
              {isVi ? 'MỤC LỤC NHANH' : 'QUICK JUMP'}
            </div>
            <div className="docs-toc-list">
              {toc.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`docs-toc-item level-${item.level} ${activeHeadingId === item.id ? 'active' : ''}`}
                  onClick={() => handleJumpToSection(item.id)}
                >
                  {item.text}
                </button>
              ))}
            </div>
            <div className="docs-toc-meta mono">
              <div>{toc.length} {isVi ? 'mục chính' : 'sections'}</div>
              <div>{wordCount.toLocaleString('en-US')} {isVi ? 'từ' : 'words'}</div>
              <div>{isVi ? 'WebGL nền: Tạm dừng (0% GPU)' : 'Bg WebGL: Paused (0% GPU)'}</div>
            </div>
          </aside>

          <article ref={articleRef} className="docs-article-pane scroll-contain">
            {blocks.map((block, idx) => renderBlock(block, idx))}
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}
