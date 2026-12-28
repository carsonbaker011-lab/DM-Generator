import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), pad: resolve(import.meta.dirname, 'c.html') } } } });
