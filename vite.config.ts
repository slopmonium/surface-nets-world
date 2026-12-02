import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works from any path, including a GitHub Pages project site.
  base: './',
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js is most of the app bundle.
    chunkSizeWarningLimit: 900
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
});
