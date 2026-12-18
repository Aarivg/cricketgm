import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** `vite build --mode solo` makes one offline HTML file with solo play only. */
export default defineConfig(({ mode }) => ({
  root: 'client',
  plugins: [react(), ...(mode === 'solo' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'solo' ? '../dist/solo' : '../dist/client', emptyOutDir: true },
}));
