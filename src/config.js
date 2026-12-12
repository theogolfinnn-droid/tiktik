const env = import.meta.env;
const snippet = env.VITE_FIREBASE_SNIPPET || '';
const pick = (key) => (snippet.match(new RegExp(`${key}\\s*:\\s*["']([^"']+)["']`)) || [])[1] || '';
const value = (envKey, key, fallback = '') => env[envKey] || pick(key) || fallback;

export const firebaseConfig = {
  apiKey: value('VITE_FIREBASE_API_KEY', 'apiKey'),
  authDomain: value('VITE_FIREBASE_AUTH_DOMAIN', 'authDomain', 'tiktik-b347d.firebaseapp.com'),
  projectId: value('VITE_FIREBASE_PROJECT_ID', 'projectId', 'tiktik-b347d'),
  storageBucket: value('VITE_FIREBASE_STORAGE_BUCKET', 'storageBucket', 'tiktik-b347d.firebasestorage.app'),
  messagingSenderId: value('VITE_FIREBASE_MESSAGING_SENDER_ID', 'messagingSenderId', '828969670313'),
  appId: value('VITE_FIREBASE_APP_ID', 'appId', '1:828969670313:web:40ce64bc39474f49dbbbb8'),
};

export const vapidPublicKey = env.VITE_VAPID_PUBLIC_KEY || '';

export const recipeAiUrl = env.VITE_RECIPE_AI_URL || 'https://tiktik-recipes.theogolfinnn.workers.dev';
