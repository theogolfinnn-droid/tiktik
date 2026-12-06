import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import base from '../vite.config.js';

const m = (f) => fileURLToPath(new URL(`./mock/${f}`, import.meta.url));

export default mergeConfig(base, defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  build: { outDir: 'tests/.mock-dist', emptyOutDir: true },
  define: {
    'import.meta.env.VITE_FIREBASE_API_KEY': '"mock"',
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': '"mock"',
  },
  resolve: {
    alias: [
      { find: /^firebase\/firestore$/, replacement: m('firestore.js') },
      { find: /^firebase\/auth$/, replacement: m('auth.js') },
      { find: /^firebase\/app$/, replacement: m('app.js') },
    ],
  },
}));
