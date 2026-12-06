import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split("\\").join("/");
          if (n.includes("node_modules/three")) return "three";
          if (
            n.includes("node_modules/react") ||
            n.includes("node_modules/react-dom") ||
            n.includes("node_modules/scheduler")
          ) {
            return "react";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/engines/") ||
            n.includes("/src/components/DiTheaterViewport") ||
            n.includes("/src/engine/colorScience")
          ) {
            return "graphics-aaa";
          }
          if (
            n.includes("/src/components/WorkbenchDeep") ||
            n.includes("/src/components/ScopesToneMapTab") ||
            n.includes("/src/components/ColorCheckerTab") ||
            n.includes("/src/components/LutExportTab")
          ) {
            return "workbench-deep";
          }
          if (n.includes("/src/components/ProjectDocsDrawer") || n.includes("/docs/")) {
            return "project-docs";
          }
          return undefined;
        },
      },
    },
  },
});
