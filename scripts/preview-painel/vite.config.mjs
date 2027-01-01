import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({ root: raiz, base: './', plugins: [react()], build: { outDir: process.env.PREVIEW_OUT || '/tmp/preview-painel-dist', emptyOutDir: true, assetsInlineLimit: 100000000, cssCodeSplit: false, modulePreload: false } });
