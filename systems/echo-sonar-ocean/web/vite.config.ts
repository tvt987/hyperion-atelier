import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/echo-sonar-ocean/",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 650,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing")
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.replace(/\\/g, "/");
          if (
            n.includes("node_modules/three/examples/jsm/postprocessing") ||
            n.includes("node_modules/three/examples/jsm/shaders")
          ) {
            return "three-postprocessing";
          }
          if (n.includes("node_modules/three")) {
            return "three";
          }
          if (
            n.includes("node_modules/react") ||
            n.includes("node_modules/react-dom") ||
            n.includes("node_modules/scheduler") ||
            n.includes("vite/preload-helper")
          ) {
            return "react-vendor";
          }
          if (
            n.includes("/src/engine/sonarAcoustics") ||
            n.includes("/src/engine/apiClient")
          ) {
            return "acoustics-core";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/engine/abyssalSceneEngine") ||
            n.includes("/src/engine/abyssalActivityDirector") ||
            n.includes("/src/engine/abyssalGuidedTour") ||
            n.includes("/src/engine/sonarAudioFoley") ||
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
