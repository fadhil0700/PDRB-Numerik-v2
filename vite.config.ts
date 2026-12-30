import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'PDRB-Numerik v2',
        short_name: 'PDRB-Numerik',
        description: 'Platform Analitik, Audit, dan Pemodelan Numerik PDRB Local-First (0-Server)',
        theme_color: '#1E3A8A',
        background_color: '#F8FAFC',
        display: 'standalone',
        lang: 'id',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ['echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers'],
          exceljs: ['exceljs'],
          katex: ['katex'],
          dexie: ['dexie', 'dexie-react-hooks'],
          fuse: ['fuse.js'],
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
});
