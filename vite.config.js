import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// GitHub Pages project sites live at https://<user>.github.io/<repo>/
// The deploy workflow sets BASE_PATH to "/<repo>/" automatically.
// Locally (npm run dev) it stays "/".
export default defineConfig(({ mode }) => ({
  base: mode === 'single' ? './' : (process.env.BASE_PATH || './'),
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    assetsInlineLimit: mode === 'single' ? 100000000 : 4096,
    chunkSizeWarningLimit: 2000,
  },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
}));
