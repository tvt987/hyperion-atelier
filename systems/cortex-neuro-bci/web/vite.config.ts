import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing") &&
            !dep.includes("three-postprocessing") &&
            !dep.includes("graphics-aaa") &&
            !dep.includes("three-"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.split("\\").join("/");
          if (norm.includes("vite/preload-helper")) {
            return "react";
          }
          if (
            norm.includes("three/examples/jsm/postprocessing") ||
            norm.includes("three/examples/jsm/shaders") ||
            norm.includes("/src/graphics/lazyPostProcessing")
          ) {
            return "three-postprocessing";
          }
          if (norm.includes("node_modules/three")) {
            return "three";
          }
          if (
            norm.includes("node_modules/react") ||
            norm.includes("node_modules/react-dom") ||
            norm.includes("node_modules/scheduler")
          ) {
            return "react";
          }
          if (norm.includes("/src/engine/neuroDsp")) {
            return "neuro-dsp";
          }
          if (
            norm.includes("/src/graphics/") ||
            norm.includes("/src/components/CorticalViewport3D") ||
            norm.includes("/src/engines/")
          ) {
            return "graphics-aaa";
          }
          if (
            norm.includes("/src/components/WorkbenchDeep") ||
            norm.includes("/src/components/EegCharts") ||
            norm.includes("/src/components/KalmanSpikeLab") ||
            norm.includes("/src/components/SpectralChannelsTab") ||
            norm.includes("/src/components/MotorP300Tab") ||
            norm.includes("/src/components/CalibrationExportTab")
          ) {
            return "workbench-deep";
          }
          return undefined;
        },
      },
    },
  },
});
