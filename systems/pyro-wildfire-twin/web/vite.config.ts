import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/pyro-wildfire-twin/",
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const normalized = id.replace(/\\/g, "/");
          if (normalized.includes("node_modules/three")) {
            return "three";
          }
          if (
            normalized.includes("node_modules/react/") ||
            normalized.includes("node_modules/react-dom/") ||
            normalized.includes("node_modules/scheduler/")
          ) {
            return "react";
          }
          if (
            normalized.includes("/src/graphics/") ||
            normalized.includes("/src/engines/")
          ) {
            return "graphics-aaa";
          }
          if (normalized.includes("/src/components/workbench/")) {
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
