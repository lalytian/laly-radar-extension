import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: resolve(ROOT_DIR, 'sidepanel.html'),
        background: resolve(ROOT_DIR, 'src/background.ts'),
        contentBridge: resolve(ROOT_DIR, 'src/contentBridge.ts'),
        pageMarker: resolve(ROOT_DIR, 'src/pageMarker.ts'),
        pageTranslate: resolve(ROOT_DIR, 'src/features/translate/pageTranslateScript.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') return 'background.js';
          if (chunkInfo.name === 'contentBridge') return 'content-bridge.js';
          if (chunkInfo.name === 'pageMarker') return 'page-marker.js';
          if (chunkInfo.name === 'pageTranslate') return 'page-translate.js';
          return 'assets/[name].js';
        },
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/') ||
            normalized.includes('/node_modules/zustand/')
          ) {
            return 'vendor-react';
          }
          if (normalized.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (
            normalized.includes('/node_modules/motion/') ||
            normalized.includes('/node_modules/framer-motion/') ||
            normalized.includes('/node_modules/@floating-ui/')
          ) {
            return 'vendor-motion';
          }
          return undefined;
        },
      },
    },
  },
});
