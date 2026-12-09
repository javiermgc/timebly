import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { resolvePort } from './src/server/port.ts';

// The dev proxy follows the API's PORT so `npm run dev` keeps working with a custom port.
const api = `http://127.0.0.1:${resolvePort(process.env)}`;

export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Timebly',
        short_name: 'Timebly',
        description: 'Timeboxing: brain dump, Top 3 y cajas de tiempo.',
        lang: 'es',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        background_color: '#111215',
        theme_color: '#111215',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/healthz/],
        // Data never goes through the SW cache: it lives in IndexedDB.
        runtimeCaching: [],
        importScripts: ['/sw-push.js'],
      },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: api, changeOrigin: false },
      '/healthz': api,
    },
  },
});
