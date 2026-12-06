import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/helios-climate-grid/",
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const n = id.replace(/\\/g, "/");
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
            n.includes("/src/graphics/") ||
            n.includes("/src/engines/heliosSceneEngine") ||
            n.includes("/src/components/HeliosClimateStage3D")
          ) {
            return "graphics-aaa";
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
