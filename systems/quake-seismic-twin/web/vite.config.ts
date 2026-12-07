import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes('ProjectDocsDrawer') &&
            !dep.includes('workbench-deep') &&
            !dep.includes('postprocessing') &&
            !dep.includes('three-postprocessing'),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.replace(/\\/g, '/');
          if (n.includes('vite/preload-helper')) {
            return 'react-vendor';
          }
          if (
            n.includes('node_modules/three/examples/jsm/postprocessing') ||
            n.includes('node_modules/three/examples/jsm/shaders')
          ) {
            return 'three-postprocessing';
          }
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
          if (n.includes('/src/engine/seismicPhysics')) {
            return 'physics-core';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/engine/seismicActivityDirector') ||
            n.includes('/src/engine/seismicAudioFoley') ||
            n.includes('/src/engine/seismicGuidedTour') ||
            n.includes('/src/engine/seismicBasin3dEngine') ||
            n.includes('/src/engine/seismicGeometryBuilders') ||
            n.includes('/src/engine/seismicUrbanContext') ||
            n.includes('/src/components/Seismic3DViewport')
          ) {
            return 'graphics-aaa';
          }
          if (
            n.includes('/src/components/ObservatoryWorkbenchDrawer') ||
            n.includes('/src/components/SeismogramEewTab') ||
            n.includes('/src/components/BaseIsolationTab') ||
            n.includes('/src/components/QuakeMLExportTab') ||
            n.includes('/src/components/HistoricalComparePanel') ||
            n.includes('/src/engine/seismicAnalytics') ||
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
