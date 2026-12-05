import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: ['es2019', 'safari13', 'chrome80', 'firefox78'],
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
