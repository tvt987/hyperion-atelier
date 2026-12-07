import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";

export type ProjectDocId =
  | "project-overview"
  | "user-guide"
  | "tech-architecture"
  | "engineering-skills";

export interface ProjectDocEntry {
  readonly id: ProjectDocId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: "01" | "02" | "03" | "04";
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly content: string;
}

export const PROJECT_DOCS_CATALOG: readonly ProjectDocEntry[] = [
  {
    id: "project-overview",
    index: 0,
    code: "01",
    filename: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    subtitleVi: "Bài toán WUI, mục tiêu hệ thống, Living World 3D & ROI",
    subtitleEn: "WUI domain problem, system goals, Living World 3D & ROI",
    content: overviewDoc,
  },
  {
    id: "user-guide",
    index: 1,
    code: "02",
    filename: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    subtitleVi: "Thao tác 3D, 4 pha hoạt cảnh, ngăn phân tích & phím tắt",
    subtitleEn: "3D controls, 4 choreography phases, drawers & shortcuts",
    content: userGuideDoc,
  },
  {
    id: "tech-architecture",
    index: 2,
    code: "03",
    filename: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Architecture",
    subtitleVi: "Stack thực tế, 8 GLSL shaders, 60 FPS SwiftShader & CSP",
    subtitleEn: "Exact stack, 8 GLSL shaders, 60 FPS SwiftShader & CSP",
    content: techArchDoc,
  },
  {
    id: "engineering-skills",
    index: 3,
    code: "04",
    filename: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Skills",
    subtitleVi: "Ma trận kỹ năng Kiến trúc sư, Toán 3D, Hiệu năng & CI/CD",
    subtitleEn: "Architect, 3D Math, Performance & CI/CD skills matrix",
    content: skillsDoc,
  },
] as const;
