import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/nexus-gpu-raycluster/",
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three")) {
            return "three";
          }
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "react";
          }
          if (id.includes("/src/engine/") || id.includes("\\src\\engine\\")) {
            return "fabric-engine";
          }
          if (id.includes("/src/i18n/") || id.includes("\\src\\i18n\\")) {
            return "i18n";
          }
          return undefined;
        },
      },
    },
  },
});
