import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.split('\\').join('/');
          if (norm.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (
            norm.includes('node_modules/react/') ||
            norm.includes('node_modules/react-dom/') ||
            norm.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (
            norm.includes('/src/graphics/') ||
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
          return undefined;
        }
      }
    }
  }
});
