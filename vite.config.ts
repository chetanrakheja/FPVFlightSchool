import { defineConfig } from 'vite';

// Relative base: the build works from any folder on any static host.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
});
