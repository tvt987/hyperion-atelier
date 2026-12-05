import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/echo-sonar-ocean/",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.replace(/\\/g, "/");
          if (n.includes("node_modules/three")) {
            return "three";
          }
          if (
            n.includes("node_modules/react") ||
            n.includes("node_modules/react-dom") ||
            n.includes("node_modules/scheduler")
          ) {
            return "react-vendor";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/engine/abyssalSceneEngine") ||
            n.includes("/src/components/BathymetryCanvas3D")
          ) {
            return "graphics-aaa";
          }
          if (n.includes("/src/components/AcousticsWorkbenchDrawer")) {
            return "workbench-deep";
          }
          return undefined;
        },
      },
    },
  },
});
