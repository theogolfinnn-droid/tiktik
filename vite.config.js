import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import i18nPlugin from './i18n-babel.cjs';

export default defineConfig({
  base: process.env.BASE_PATH || './',
  plugins: [
    react({ babel: { plugins: [i18nPlugin] } }),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'] },
      manifest: {
        name: 'TikTik',
        short_name: 'TikTik',
        description: 'Shared shopping list and household chores for two.',
        theme_color: '#f6f7f9',
        background_color: '#f6f7f9',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './#/today',
        scope: './',
        shortcuts: [
          { name: 'Shopping', short_name: 'Shopping', url: './#/shopping', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Household Chores', short_name: 'Chores', url: './#/chores', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Meals', short_name: 'Meals', url: './#/meals', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'My List', short_name: 'My List', url: './#/mylist', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Athens', short_name: 'Athens', url: './#/athens', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react';
        },
      },
    },
  },
});
