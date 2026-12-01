import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// FitMate is served from any folder ("./" base) and uses hash routing,
// so the built app works on any static host, in a sub-folder, and offline.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        id: './',
        name: 'FitMate — Fitness Companion',
        short_name: 'FitMate',
        description:
          'Personal fitness companion: smart home workouts, recovery check-ins, progress tracking. Works offline, data stays on your device.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'any',
        background_color: '#000000',
        theme_color: '#000000',
        categories: ['health', 'fitness', 'lifestyle'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Start a workout', short_name: 'Workout', url: './#/train', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Log today', short_name: 'Log', url: './#/progress?log=1', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Breathe', short_name: 'Breathe', url: './#/calm/sigh?min=2', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
  server: { port: 5190, strictPort: false },
  preview: { port: 5191 },
});
