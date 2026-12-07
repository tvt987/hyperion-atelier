import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 720,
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
          const n = id.split('\\').join('/');
          if (
            n.includes('vite/preload-helper') ||
            n.includes('node_modules/react/') ||
            n.includes('node_modules/react-dom/') ||
            n.includes('node_modules/scheduler/')
          ) {
            return 'react';
          }
          if (
            n.includes('node_modules/three/examples/jsm/postprocessing/') ||
            n.includes('node_modules/three/examples/jsm/shaders/')
          ) {
            return 'three-postprocessing';
          }
          if (n.includes('node_modules/three')) {
            return 'three';
          }
          if (
            n.includes('/src/engine/swarmPhysics.ts') ||
            n.includes('/src/engine/uwbSlam.ts') ||
            n.includes('/src/engine/consensus.ts') ||
            n.includes('/src/engine/swarmAnalytics.ts') ||
            n.includes('/src/engine/types.ts')
          ) {
            return 'swarm-core';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/engines/') ||
            n.includes('/src/components/TacticalAirspaceScene.tsx')
          ) {
            return 'graphics-aaa';
          }
          if (
            n.includes('/src/components/WorkbenchDeepLabs.tsx') ||
            n.includes('/src/components/OrcaUwbSlamTab.tsx') ||
            n.includes('/src/components/AntiJammingConsensusTab.tsx') ||
            n.includes('/src/components/MavlinkExportTab.tsx') ||
            n.includes('/src/components/SeparationChart.tsx') ||
            n.includes('/src/components/UwbRmseChart.tsx') ||
            n.includes('/src/engine/mavlinkExport.ts') ||
            n.includes('/src/engine/chaosSloStressEngine.ts') ||
            n.includes('/src/engine/deterministicReplayCodec.ts')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.ts'],
  },
});
