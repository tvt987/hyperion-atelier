import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 650,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("project-docs") &&
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing") &&
            !dep.includes("three-postprocessing"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split("\\").join("/");
          if (
            n.includes("vite/preload-helper") ||
            n.includes("node_modules/react") ||
            n.includes("node_modules/react-dom") ||
            n.includes("node_modules/scheduler")
          ) {
            return "react";
          }
          if (
            n.includes("node_modules/three/examples/jsm/postprocessing") ||
            n.includes("node_modules/three/examples/jsm/shaders")
          ) {
            return "three-postprocessing";
          }
          if (n.includes("node_modules/three")) return "three";
          if (
            n.includes("/src/engine/") ||
            n.includes("/src/engines/")
          ) {
            return "color-engine";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/components/DiTheaterViewport")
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
