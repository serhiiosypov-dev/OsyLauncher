import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/target/**', '**/src-tauri/gen/**'] }
  },
  // Keep the dynamic module bootstrap's top-level await for modern Tauri WebViews.
  build: { outDir: 'dist', emptyOutDir: true, target: 'esnext' }
});
