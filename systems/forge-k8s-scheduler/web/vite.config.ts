import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "copy-spa-404",
      closeBundle() {
        const indexHtml = resolve(__dirname, "dist/index.html");
        const fallback404 = resolve(__dirname, "dist/404.html");
        if (existsSync(indexHtml)) {
          copyFileSync(indexHtml, fallback404);
        }
      },
    },
  ],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    modulePreload: {
      polyfill: true,
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing") &&
            !dep.includes("three-postprocessing")
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.split("\\").join("/");
          if (
            norm.includes("vite/preload-helper") ||
            norm.includes("commonjsHelpers") ||
            norm.includes("node_modules/react/") ||
            norm.includes("node_modules/react-dom/") ||
            norm.includes("node_modules/scheduler/")
          ) {
            return "react";
          }
          if (
            norm.includes("node_modules/three/examples/jsm/postprocessing/") ||
            norm.includes("node_modules/postprocessing/")
          ) {
            return "three-postprocessing";
          }
          if (norm.includes("node_modules/three")) {
            return "three";
          }
          if (
            norm.includes("/src/components/ProjectDocsDrawer") ||
            norm.includes("/src/docs/")
          ) {
            return "ProjectDocsDrawer";
          }
          if (
            norm.includes("/src/components/WorkbenchDeep") ||
            norm.includes("/src/engine/manifestExporter")
          ) {
            return "workbench-deep";
          }
          if (
            norm.includes("/src/engine/") ||
            norm.includes("/src/engines/") ||
            norm.includes("/src/i18n/")
          ) {
            return "k8s-core";
          }
          if (
            norm.includes("/src/graphics/") ||
            norm.includes("/src/components/ClusterScene3D")
          ) {
            return "k8s-stage";
          }
          return undefined;
        },
      },
    },
  },
});
