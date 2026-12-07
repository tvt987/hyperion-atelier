import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/pyro-wildfire-twin/",
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    modulePreload: {
      resolveDependencies(_filename: string, deps: string[]) {
        return deps.filter(
          (dep) =>
            !dep.includes("three") &&
            !dep.includes("postprocessing") &&
            !dep.includes("graphics-aaa") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("project-docs"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          const normalized = id.replace(/\\/g, "/");
          if (normalized.includes("node_modules/three/examples/jsm/postprocessing")) {
            return "three-postprocessing";
          }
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
            normalized.includes("/src/components/ProjectDocsDrawer") ||
            normalized.includes("/src/docs/")
          ) {
            return "project-docs";
          }
          if (normalized.includes("/src/components/workbench/")) {
            return "workbench-deep";
          }
          if (
            normalized.includes("/src/graphics/") ||
            normalized.includes("/src/engines/")
          ) {
            return "graphics-aaa";
          }
          if (
            normalized.includes("/src/physics/") ||
            normalized.includes("/src/components/Icons")
          ) {
            return "physics-core";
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
