import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  // relative asset and data paths, so the build works from any folder (e.g. GitHub Pages /APSCSCL/)
  base: './',
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: { port: 5180 },
  preview: { port: 4180 },
  test: { environment: 'node' },
} as any);
