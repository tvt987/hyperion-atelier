import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (n.includes('node_modules')) {
            if (
              n.includes('/react/') ||
              n.includes('/react-dom/') ||
              n.includes('/scheduler/')
            ) {
              return 'react';
            }
            if (n.includes('/three/') || n.includes('/src/components/HeroShowcaseStage3D')) {
              return 'three';
            }
          }
          if (n.includes('/src/components/HeroShowcaseStage3D')) {
            return 'three';
          }
          if (
            n.includes('/src/components/GlobalCrisisWarRoomDrawer') ||
            n.includes('/src/engines/federatedCascadeKernel')
          ) {
            return 'crisis-war-room';
          }
          if (
            n.includes('/src/data/atelierContent') ||
            n.includes('/src/data/proToolsCatalog') ||
            n.includes('/src/engines/aiTwinEngine') ||
            n.includes('/src/engines/galleryFilter') ||
            n.includes('/src/engines/constellationLayout') ||
            n.includes('/src/components/FlagshipCard') ||
            n.includes('/src/components/FlagshipDock') ||
            n.includes('/src/components/GalleryFilterBar') ||
            n.includes('/src/components/KineticText') ||
            n.includes('/src/components/LiquidGlassFilter') ||
            n.includes('/src/engines/ambientAudio') ||
            n.includes('/src/engines/tactileAudio') ||
            n.includes('/src/engines/voicePilot') ||
            n.includes('/src/engines/accentEngine') ||
            n.includes('/src/engines/themeTransition') ||
            n.includes('/src/engines/mathUtils')
          ) {
            return 'data';
          }
          if (
            n.includes('/src/components/AskTinhModal') ||
            n.includes('/src/components/CommandPaletteModal') ||
            n.includes('/src/components/DistributedSystemsLab') ||
            n.includes('/src/components/LiveInspectorDrawer') ||
            n.includes('/src/components/PlatformInspectorPopover') ||
            n.includes('/src/components/NavierStokesFluidCanvas') ||
            n.includes('/src/components/WebGpuAmbientField') ||
            n.includes('/src/components/HeroApiProofPanel') ||
            n.includes('/src/engines/simulationCore') ||
            n.includes('/src/engines/webgpuShaders')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
