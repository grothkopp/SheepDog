import { defineConfig } from 'vite';

// relative base, so the build runs under /SheepDog/ on GitHub Pages and anywhere else
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
