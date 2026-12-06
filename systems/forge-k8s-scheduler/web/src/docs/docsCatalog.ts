import overviewMd from "../../docs/01-project-overview.md?raw";
import userGuideMd from "../../docs/02-user-guide.md?raw";
import techArchMd from "../../docs/03-tech-architecture.md?raw";
import skillsMd from "../../docs/04-engineering-skills.md?raw";

export interface ProjectDocItem {
  readonly id: string;
  readonly index: number;
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly markdown: string;
}

export const PROJECT_DOCS_CATALOG: readonly ProjectDocItem[] = [
  {
    id: "overview",
    index: 0,
    filename: "01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    titleVi: "Tổng Quan Dự Án",
    titleEn: "Project Overview",
    markdown: overviewMd,
  },
  {
    id: "user-guide",
    index: 1,
    filename: "02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    titleVi: "Hướng Dẫn Sử Dụng",
    titleEn: "User Guide",
    markdown: userGuideMd,
  },
  {
    id: "tech-architecture",
    index: 2,
    filename: "03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Architecture",
    titleVi: "Công Nghệ Bên Trong",
    titleEn: "Tech Stack & Architecture",
    markdown: techArchMd,
  },
  {
    id: "engineering-skills",
    index: 3,
    filename: "04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Eng Skills",
    titleVi: "Kỹ Năng Kỹ Thuật",
    titleEn: "Engineering Skills Matrix",
    markdown: skillsMd,
  },
] as const;

export interface DocHeading {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly text: string;
}

export function slugifyHeading(text: string, ordinal: number): string {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `doc-sec-${ordinal}-${base || "section"}`;
}

export function extractDocHeadings(markdown: string): DocHeading[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const headings: DocHeading[] = [];
  let inCodeFence = false;
  let ordinal = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (!match) continue;
    const level = match[1].length as 1 | 2 | 3;
    const text = match[2].replace(/\s+#+\s*$/, "").trim();
    ordinal += 1;
    headings.push({
      id: slugifyHeading(text, ordinal),
      level,
      text,
    });
  }

  return headings;
}
