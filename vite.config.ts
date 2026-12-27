import { defineConfig } from 'vite';
import { offline } from './src/offline/build.ts';

// Relative base: the build works from any folder on any static host.
export default defineConfig({
  base: './',
  // Flying without internet. If a published service worker is bad: offline(false), and publish. See the README.
  plugins: [offline(process.env.OFFLINE !== 'off')],
  build: { chunkSizeWarningLimit: 900 },
});
