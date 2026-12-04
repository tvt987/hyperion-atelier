import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/ledger-sepa-iso/',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/src/engine/') || id.includes('\\src\\engine\\')) {
            return 'sepa-engine';
          }
          if (id.includes('/src/i18n/') || id.includes('\\src\\i18n\\')) {
            return 'sepa-i18n';
          }
          return undefined;
        }
      }
    }
  }
});
