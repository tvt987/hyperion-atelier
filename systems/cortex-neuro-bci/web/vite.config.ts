import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.split("\\").join("/");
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
          if (
            norm.includes("/src/graphics/") ||
            norm.includes("/src/components/CorticalViewport3D") ||
            norm.includes("/src/engine/neuroDsp") ||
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
