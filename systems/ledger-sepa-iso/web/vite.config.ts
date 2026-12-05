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
      resolveDependencies: (_filename, deps) => deps.filter((dep) => !dep.includes('workbench-deep')),
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (
            n.includes('node_modules/react/') ||
            n.includes('node_modules/react-dom/') ||
            n.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (
            n.includes('node_modules/three/') ||
            n.includes('src/graphics/') ||
            n.includes('src/engine/') ||
            n.includes('src/components/ClearingHub3D')
          ) {
            return 'stage-webgl';
          }
          if (
            n.includes('src/components/DeepWorkbench') ||
            n.includes('src/components/SctPipelineTab') ||
            n.includes('src/components/LiquidityNettingTab') ||
            n.includes('src/components/IsoXmlExportTab') ||
            n.includes('src/components/LatencyWaterfallChart') ||
            n.includes('src/components/LiquidityComparisonChart')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
});
