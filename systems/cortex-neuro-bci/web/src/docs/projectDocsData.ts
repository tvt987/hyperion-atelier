import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";

export type ProjectDocId =
  | "overview"
  | "user-guide"
  | "tech-architecture"
  | "engineering-skills";

export interface ProjectDocEntry {
  readonly id: ProjectDocId;
  readonly tabIndex: number;
  readonly filename: string;
  readonly code: string;
  readonly tabLabelEn: string;
  readonly tabLabelVi: string;
  readonly titleEn: string;
  readonly titleVi: string;
  readonly content: string;
}

function normalizeDoc(raw: string): string {
  return raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    tabIndex: 0,
    filename: "01-project-overview.md",
    code: "01",
    tabLabelEn: "01 Overview",
    tabLabelVi: "01 Tổng Quan",
    titleEn: "Project Overview & Clinical ROI",
    titleVi: "Tổng Quan Dự Án & Giá Trị Lâm Sàng",
    content: normalizeDoc(overviewDoc),
  },
  {
    id: "user-guide",
    tabIndex: 1,
    filename: "02-user-guide.md",
    code: "02",
    tabLabelEn: "02 User Guide",
    tabLabelVi: "02 Hướng Dẫn",
    titleEn: "Interactive User Guide & Workflows",
    titleVi: "Hướng Dẫn Sử Dụng & Quy Trình",
    content: normalizeDoc(userGuideDoc),
  },
  {
    id: "tech-architecture",
    tabIndex: 2,
    filename: "03-tech-architecture.md",
    code: "03",
    tabLabelEn: "03 Tech & Arch",
    tabLabelVi: "03 Công Nghệ",
    titleEn: "Tech Stack, DSP Twin & 60 FPS Architecture",
    titleVi: "Công Nghệ Bên Trong & Kiến Trúc 60 FPS",
    content: normalizeDoc(techArchDoc),
  },
  {
    id: "engineering-skills",
    tabIndex: 3,
    filename: "04-engineering-skills.md",
    code: "04",
    tabLabelEn: "04 Skills",
    tabLabelVi: "04 Kỹ Năng",
    titleEn: "Engineering Skills & Verification Matrix",
    titleVi: "Ma Trận Kỹ Năng Kỹ Thuật",
    content: normalizeDoc(skillsDoc),
  },
] as const;

export interface DocSectionHeading {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

export function slugifyHeading(text: string, index: number): string {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean ? `doc-sec-${index}-${clean.slice(0, 42)}` : `doc-sec-${index}`;
}

export function extractDocSections(markdown: string): DocSectionHeading[] {
  const sections: DocSectionHeading[] = [];
  const lines = normalizeDoc(markdown).split("\n");
  let inFence = false;
  let headingCounter = 0;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (match) {
      const level = match[1].length;
      const text = match[2].replace(/\*\*/g, "").replace(/`/g, "").trim();
      if (level === 2) {
        sections.push({
          id: slugifyHeading(text, headingCounter),
          text,
          level,
        });
      }
      headingCounter += 1;
    }
  }
  return sections;
}
