import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/helios-climate-grid/",
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    modulePreload: {
      resolveDependencies(_filename: string, deps: string[]) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const n = id.replace(/\\/g, "/");
          if (
            n.includes("node_modules/three/examples/jsm/postprocessing") ||
            n.includes("node_modules/three/examples/jsm/shaders")
          ) {
            return "postprocessing";
          }
          if (n.includes("node_modules/three")) {
            return "vendor-three";
          }
          if (
            n.includes("node_modules/react") ||
            n.includes("node_modules/react-dom") ||
            n.includes("node_modules/scheduler")
          ) {
            return "vendor-react";
          }
          if (
            n.includes("/src/components/ProjectDocsDrawer") ||
            n.includes("/docs/")
          ) {
            return "ProjectDocsDrawer";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/engines/heliosSceneEngine") ||
            n.includes("/src/engines/climateTourDirector") ||
            n.includes("/src/engines/climateAudioFoley") ||
            n.includes("/src/components/HeliosClimateStage3D")
          ) {
            return "graphics-aaa";
          }
          if (
            n.includes("/src/engine/climatePhysics") ||
            n.includes("/src/engine/apiClient") ||
            n.includes("preload-helper")
          ) {
            return "climate-core";
          }
          if (
            n.includes("/src/components/AnalyticsDrawer") ||
            n.includes("/src/components/ForecastCharts") ||
            n.includes("/src/components/ShortcutsModal") ||
            n.includes("/src/engine/deterministicReplayCodec")
          ) {
            return "workbench-deep";
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
