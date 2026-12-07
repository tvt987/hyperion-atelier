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
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split("\\").join("/");
          if (
            n.includes("vite/preload-helper") ||
            n.includes("/node_modules/react/") ||
            n.includes("/node_modules/react-dom/") ||
            n.includes("/node_modules/scheduler/")
          ) {
            return "react";
          }
          if (
            n.includes("/node_modules/three/examples/jsm/postprocessing/") ||
            n.includes("/node_modules/three/examples/jsm/shaders/")
          ) {
            return "three-postprocessing";
          }
          if (n.includes("/node_modules/three/")) {
            return "three";
          }
          if (
            n.includes("/src/engine/presets") ||
            n.includes("/src/engine/breachGraphTwin") ||
            n.includes("/src/engine/spiffeAuthTwin") ||
            n.includes("/src/engine/zanzibarTwin")
          ) {
            return "engine-core";
          }
          if (
            n.includes("/src/components/CitadelStage3D") ||
            n.includes("/src/graphics/") ||
            n.includes("/src/engines/")
          ) {
            return "citadel-stage";
          }
          if (
            n.includes("/src/components/WorkbenchDeep") ||
            n.includes("/src/components/ZanzibarRebacTab") ||
            n.includes("/src/components/BreachBlastRadiusTab") ||
            n.includes("/src/components/PolicyExportTab") ||
            n.includes("/src/components/IdentityChartsSvg") ||
            n.includes("/src/engine/policyExporter") ||
            n.includes("/src/engine/policyPrecedenceTwin")
          ) {
            return "workbench-deep";
          }
          if (
            n.includes("/src/components/ProjectDocsDrawer") ||
            n.includes("/docs/")
          ) {
            return "project-docs";
          }
          return undefined;
        },
      },
    },
  },
});
