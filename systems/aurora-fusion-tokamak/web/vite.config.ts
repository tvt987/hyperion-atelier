import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split("\\").join("/");
          if (
            n.includes("/node_modules/react/") ||
            n.includes("/node_modules/react-dom/") ||
            n.includes("/node_modules/scheduler/")
          ) {
            return "react";
          }
          if (n.includes("/node_modules/three/")) {
            return "three";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/components/TokamakScene3D") ||
            n.includes("/src/engine/tokamakComputeBridge") ||
            n.includes("/src/engine/splitmix32")
          ) {
            return "graphics-aaa";
          }
          if (
            n.includes("/src/components/DeepWorkbench") ||
            n.includes("/src/components/LawsonAnalyticsTab") ||
            n.includes("/src/components/MhdControlTab") ||
            n.includes("/src/components/ImasExportTab") ||
            n.includes("/src/components/LawsonChartSvg") ||
            n.includes("/src/components/QuenchTimelineSvg")
          ) {
            return "workbench-deep";
          }
          if (
            n.includes("/src/components/ProjectDocsDrawer") ||
            n.includes("/docs/01-project-overview.md") ||
            n.includes("/docs/02-user-guide.md") ||
            n.includes("/docs/03-tech-architecture.md") ||
            n.includes("/docs/04-engineering-skills.md")
          ) {
            return "project-docs";
          }
          return undefined;
        },
      },
    },
  },
});
