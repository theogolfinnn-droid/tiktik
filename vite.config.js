import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import i18nPlugin from './i18n-babel.cjs';
import { readdirSync } from 'node:fs';

export default defineConfig({
  base: process.env.BASE_PATH || './',
  plugins: [
    {
      name: 'section-manifest',
      enforce: 'post',
      generateBundle(_, bundle) {
        for (const f of Object.values(bundle)) {
          if (f.type === 'asset' && f.fileName.endsWith('.html') && String(f.source).includes('name="tiktik-root"')) f.source = String(f.source).replace(/<link rel="manifest" href="\.\/manifest\.webmanifest">/, '');
        }
      },
    },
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
        id: '../../',
        start_url: './apps/main/#/today',
        share_target: { action: './apps/main/share-target', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: ['image/*', 'application/pdf'] }] } },
        scope: './apps/main/',
        shortcuts: [
          { name: 'Shopping', short_name: 'Shopping', url: './apps/main/#/shopping', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Household Chores', short_name: 'Chores', url: './apps/main/#/chores', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Meals', short_name: 'Meals', url: './apps/main/#/meals', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'My List', short_name: 'My List', url: './apps/main/#/mylist', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Athens', short_name: 'Athens', url: './apps/main/#/athens', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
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
      input: Object.fromEntries([['index', 'index.html'], ...readdirSync('apps').map((n) => [n, `apps/${n}/index.html`])]),
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react';
        },
      },
    },
  },
});
