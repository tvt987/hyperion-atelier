import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/atlas-rail-etcs/',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    modulePreload: {
      resolveDependencies(_filename, deps, context) {
        return deps.filter((dep) => {
          if (dep.includes('ProjectDocsDrawer') || dep.includes('workbench-deep')) {
            return false;
          }
          if (
            context.hostType === 'html' &&
            (dep.includes('three-vendor') || dep.includes('graphics-aaa'))
          ) {
            return false;
          }
          return true;
        });
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.replace(/\\/g, '/');
          if (n.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (
            n.includes('node_modules/react') ||
            n.includes('node_modules/react-dom') ||
            n.includes('node_modules/scheduler')
          ) {
            return 'react-vendor';
          }
          if (n.includes('/src/engine/etcsEngine')) {
            return 'etcs-core';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/engine/alpineCorridor3dEngine') ||
            n.includes('/src/engine/railActivityDirector') ||
            n.includes('/src/engine/railAudioFoley') ||
            n.includes('/src/engine/railCinematicTour') ||
            n.includes('/src/components/CorridorScene3D') ||
            n.includes('/src/components/EtcsCabDmiOverlay')
          ) {
            return 'graphics-aaa';
          }
          if (
            n.includes('/src/components/WorkbenchDrawer') ||
            n.includes('/src/components/BrakingCurvePanel') ||
            n.includes('/src/components/RegenGridPanel') ||
            n.includes('/src/components/TimetableExportPanel') ||
            n.includes('/src/engine/exportGenerators') ||
            n.includes('/src/engine/deterministicReplayCodec')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
