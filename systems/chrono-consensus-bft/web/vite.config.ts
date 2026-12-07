import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    modulePreload: {
      resolveDependencies(_filename, deps, context) {
        if (context.hostType === 'html') {
          return deps.filter(
            (dep) =>
              !dep.includes('ProjectDocsDrawer') &&
              !dep.includes('workbench-deep') &&
              !dep.includes('observatory-stage') &&
              !dep.includes('vendor-three') &&
              !dep.includes('postprocessing') &&
              !dep.includes('three-postprocessing')
          );
        }
        return deps.filter(
          (dep) =>
            !dep.includes('postprocessing') &&
            !dep.includes('three-postprocessing')
        );
      }
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.split('\\').join('/');
          if (
            norm.includes('vite/preload-helper') ||
            norm.includes('node_modules/react/') ||
            norm.includes('node_modules/react-dom/') ||
            norm.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (
            norm.includes('node_modules/three/examples/jsm/postprocessing/') ||
            norm.includes('node_modules/postprocessing/')
          ) {
            return 'three-postprocessing';
          }
          if (norm.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (
            norm.includes('/src/graphics/') ||
            norm.includes('/src/engines/') ||
            norm.includes('/src/components/ConsensusObservatoryStage.tsx')
          ) {
            return 'observatory-stage';
          }
          if (
            norm.includes('/src/components/WorkbenchDeep.tsx') ||
            norm.includes('/src/components/AnalyticsCharts.tsx') ||
            norm.includes('/src/engine/partitionMatrix.ts') ||
            norm.includes('/src/engine/evidenceExport.ts')
          ) {
            return 'workbench-deep';
          }
          if (
            norm.includes('/src/engine/bftEngine.ts') ||
            norm.includes('/src/engine/crypto.ts') ||
            norm.includes('/src/engine/hlc.ts')
          ) {
            return 'bft-core';
          }
          return undefined;
        }
      }
    }
  }
});
