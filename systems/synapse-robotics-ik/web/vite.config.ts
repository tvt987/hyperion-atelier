import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/synapse-robotics-ik/',
  plugins: [react()],
  server: {
    proxy: {
      '/api/v1': {
        target: 'http://127.0.0.1:8062',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    modulePreload: {
      polyfill: true,
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !/project-docs|ProjectDocsDrawer|workbench-deep|postprocessing|three-postprocessing/i.test(dep)
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) {
            return 'react-vendor';
          }
          if (
            id.includes('three/examples/jsm/postprocessing') ||
            id.includes('three\\examples\\jsm\\postprocessing') ||
            id.includes('three/examples/jsm/shaders') ||
            id.includes('three\\examples\\jsm\\shaders')
          ) {
            return 'three-postprocessing';
          }
          if (id.includes('node_modules/three') || id.includes('node_modules\\three')) {
            return 'three-vendor';
          }
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules\\react') ||
            id.includes('node_modules/react-dom') ||
            id.includes('node_modules\\react-dom') ||
            id.includes('node_modules/scheduler') ||
            id.includes('node_modules\\scheduler')
          ) {
            return 'react-vendor';
          }
          if (
            id.includes('ProjectDocsDrawer') ||
            id.includes('/docs/') ||
            id.includes('\\docs\\')
          ) {
            return 'project-docs';
          }
          if (
            id.includes('/src/graphics/') ||
            id.includes('\\src\\graphics\\') ||
            id.includes('/src/engines/') ||
            id.includes('\\src\\engines\\')
          ) {
            return 'graphics-aaa';
          }
          if (id.includes('/src/components/') || id.includes('\\src\\components\\')) {
            return 'workbench-deep';
          }
          if (id.includes('/src/i18n/') || id.includes('\\src\\i18n\\')) {
            return 'i18n-dict';
          }
          if (id.includes('/src/engine/') || id.includes('\\src\\engine\\')) {
            return 'robotics-engine';
          }
          return undefined;
        },
      },
    },
  },
});
